"""Per-user spaced repetition (Leitner boxes) and daily rounds.

A word answered right on its first try of the day moves up a box and comes back after BOX_DAYS[box] days;
a miss sends it to box 0, due tomorrow. Later answers on the same day count for the round score only.
"""
from __future__ import annotations

from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from psycopg import Connection

from .deck import BY_HANZI, DECK

BOX_DAYS = [1, 1, 3, 7, 14, 30, 60, 120]
MASTERED_BOX = 4
NEVER = datetime.min.replace(tzinfo=UTC)


def user_today(tz: str, now: datetime | None = None) -> date:
    try:
        zone = ZoneInfo(tz)
    except (ZoneInfoNotFoundError, ValueError):
        zone = ZoneInfo("UTC")
    return (now or datetime.now(zone)).astimezone(zone).date()


def pick_words(conn: Connection, user_id, day: date, goal: int, exclude: set[str]) -> list[str]:
    """Due reviews first (most overdue first), then new words in deck order, then the weakest words."""
    rows = conn.execute("SELECT word, box, due, seen, correct, last_at FROM cards WHERE user_id = %s",
                        (user_id,)).fetchall()
    known = {r["word"] for r in rows if r["word"] in BY_HANZI}
    due = [r["word"] for r in sorted(rows, key=lambda r: (r["due"], r["box"])) if r["due"] <= day]
    new = [w.hanzi for w in DECK if w.hanzi not in known]
    weak = [r["word"] for r in sorted(rows, key=lambda r: (r["box"], r["correct"] / max(r["seen"], 1),
                                                           r["last_at"] or NEVER))]
    picked: list[str] = []
    for pool in (due, new, weak):
        for w in pool:
            if len(picked) >= goal:
                return picked
            if w in BY_HANZI and w not in exclude and w not in picked:
                picked.append(w)
    return picked


def current_round(conn: Connection, user: dict) -> dict:
    day = user_today(user["timezone"])
    row = conn.execute("SELECT * FROM rounds WHERE user_id = %s AND day = %s ORDER BY n DESC LIMIT 1",
                       (user["id"], day)).fetchone()
    if row is None:
        words = pick_words(conn, user["id"], day, user["daily_goal"], set())
        row = conn.execute(
            """INSERT INTO rounds (user_id, day, n, words) VALUES (%s, %s, 1, %s)
               ON CONFLICT (user_id, day, n) DO UPDATE SET n = rounds.n RETURNING *""",
            (user["id"], day, words)).fetchone()
    return row


def new_round(conn: Connection, user: dict) -> dict:
    day = user_today(user["timezone"])
    done = {r["word"] for r in conn.execute("SELECT DISTINCT word FROM answers WHERE user_id = %s AND day = %s",
                                            (user["id"], day))}
    last = conn.execute("SELECT COALESCE(MAX(n), 0) AS n FROM rounds WHERE user_id = %s AND day = %s",
                        (user["id"], day)).fetchone()["n"]
    words = pick_words(conn, user["id"], day, user["daily_goal"], done)
    return conn.execute("INSERT INTO rounds (user_id, day, n, words) VALUES (%s, %s, %s, %s) RETURNING *",
                        (user["id"], day, last + 1, words)).fetchone()


def round_state(conn: Connection, user: dict, rnd: dict | None = None) -> dict:
    rnd = rnd or current_round(conn, user)
    answers = {r["word"]: r for r in conn.execute(
        """SELECT DISTINCT ON (word) word, ok, verdict, heard FROM answers
           WHERE round_id = %s ORDER BY word, id DESC""", (rnd["id"],))}
    boxes = {r["word"]: r["box"] for r in conn.execute(
        "SELECT word, box FROM cards WHERE user_id = %s AND word = ANY(%s)", (user["id"], rnd["words"]))}
    cards = []
    for hz in rnd["words"]:
        w = BY_HANZI.get(hz)
        if w is None:
            continue
        a = answers.get(hz)
        cards.append({
            "word": w.hanzi, "pinyin": w.pinyin, "meaning": w.meaning, "level": w.level,
            "new": hz not in boxes, "box": boxes.get(hz, 0),
            "result": None if a is None else {"ok": a["ok"], "verdict": a["verdict"], "heard": a["heard"]},
        })
    return {
        "day": rnd["day"].isoformat(), "round": rnd["n"], "cards": cards, "total": len(cards),
        "answered": sum(1 for c in cards if c["result"]),
        "score": sum(1 for c in cards if c["result"] and c["result"]["ok"]),
    }


def record(conn: Connection, user: dict, word: str, ok: bool, verdict: str, heard: str) -> None:
    rnd = current_round(conn, user)
    if word not in rnd["words"]:
        raise LookupError("that word is not in the current round")
    day = rnd["day"]
    first_today = conn.execute("SELECT 1 FROM answers WHERE user_id = %s AND day = %s AND word = %s LIMIT 1",
                               (user["id"], day, word)).fetchone() is None
    conn.execute("""INSERT INTO answers (user_id, round_id, day, word, ok, verdict, heard)
                    VALUES (%s, %s, %s, %s, %s, %s, %s)""", (user["id"], rnd["id"], day, word, ok, verdict, heard))
    if not first_today:
        return
    card = conn.execute("SELECT box FROM cards WHERE user_id = %s AND word = %s", (user["id"], word)).fetchone()
    box = min((card["box"] if card else 0) + 1, len(BOX_DAYS) - 1) if ok else 0
    due = day + timedelta(days=BOX_DAYS[box])
    conn.execute(
        """INSERT INTO cards (user_id, word, box, due, seen, correct, last_at) VALUES (%s, %s, %s, %s, 1, %s, now())
           ON CONFLICT (user_id, word) DO UPDATE SET box = EXCLUDED.box, due = EXCLUDED.due,
             seen = cards.seen + 1, correct = cards.correct + EXCLUDED.correct, last_at = now()""",
        (user["id"], word, box, due, int(ok)))


def stats(conn: Connection, user: dict) -> dict:
    today = user_today(user["timezone"])
    c = conn.execute(
        """SELECT COUNT(*) AS learned, COUNT(*) FILTER (WHERE box >= %s) AS mastered,
                  COUNT(*) FILTER (WHERE due <= %s) AS due FROM cards WHERE user_id = %s""",
        (MASTERED_BOX, today, user["id"])).fetchone()
    days = [r["day"] for r in conn.execute(
        "SELECT DISTINCT day FROM answers WHERE user_id = %s ORDER BY day DESC LIMIT 400", (user["id"],))]
    streak, d = 0, today
    if days and days[0] != d:
        d -= timedelta(days=1)  # today not practised yet: the streak still runs up to yesterday
    for day in days:
        if day != d:
            break
        streak += 1
        d -= timedelta(days=1)
    return {"deck": len(DECK), "learned": c["learned"], "mastered": c["mastered"], "due": c["due"], "streak": streak}


def export(conn: Connection, user: dict) -> dict:
    """Everything kept about one user, for the "Download my data" button."""
    uid = user["id"]
    q = lambda sql: [dict(r) for r in conn.execute(sql, (uid,))]  # noqa: E731
    return {
        "user": dict(conn.execute("SELECT * FROM users WHERE id = %s", (uid,)).fetchone()),
        "sessions": q("SELECT id, created_at, expires_at, last_seen_at, revoked_at, user_agent FROM sessions "
                      "WHERE user_id = %s ORDER BY created_at"),
        "cards": q("SELECT word, box, due, seen, correct, last_at FROM cards WHERE user_id = %s ORDER BY word"),
        "rounds": q("SELECT day, n, words, created_at FROM rounds WHERE user_id = %s ORDER BY day, n"),
        "answers": q("SELECT day, word, ok, verdict, heard, created_at FROM answers WHERE user_id = %s ORDER BY id"),
        "security_log": q("SELECT at, event, detail FROM audit_log WHERE user_id = %s ORDER BY at"),
    }


def words_progress(conn: Connection, user: dict) -> list[dict]:
    cards = {r["word"]: r for r in conn.execute(
        "SELECT word, box, due, seen, correct FROM cards WHERE user_id = %s", (user["id"],))}
    out = []
    for w in DECK:
        c = cards.get(w.hanzi)
        out.append({"word": w.hanzi, "pinyin": w.pinyin, "meaning": w.meaning, "level": w.level,
                    "box": c["box"] if c else None, "due": c["due"].isoformat() if c else None,
                    "seen": c["seen"] if c else 0, "correct": c["correct"] if c else 0})
    return out
