"""Rounds, answers, per-user schedules, settings and the answer checker (with a fake recognizer)."""
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from app import schedule
from app.deck import DECK
from tests.conftest import login, pcm


def answer(client, h, word, ok=True, verdict="correct"):
    r = client.post("/v1/answers", headers=h, json={"word": word, "ok": ok, "verdict": verdict})
    assert r.status_code == 200, r.text
    return r.json()


def test_first_round_is_ten_new_words_in_deck_order(client):
    h = login(client)
    r = client.get("/v1/round", headers=h).json()
    assert r["total"] == 10 and r["round"] == 1 and r["score"] == 0
    assert [c["word"] for c in r["cards"]] == [w.hanzi for w in DECK[:10]]
    assert all(c["new"] and c["result"] is None for c in r["cards"])
    assert client.get("/v1/round", headers=h).json()["cards"] == r["cards"]  # stable within the day


def test_answers_score_and_move_cards(client, pool):
    h = login(client)
    words = [c["word"] for c in client.get("/v1/round", headers=h).json()["cards"]]
    answer(client, h, words[0], True)
    s = answer(client, h, words[1], False, "wrong")
    assert (s["score"], s["answered"]) == (1, 2)
    with pool.connection() as c:
        rows = {r["word"]: r for r in c.execute("SELECT * FROM cards")}
    today = date.today()
    assert rows[words[0]]["box"] == 1 and rows[words[0]]["due"] == today + timedelta(days=1)
    assert rows[words[1]]["box"] == 0 and rows[words[1]]["due"] == today + timedelta(days=1)


def test_only_the_first_answer_of_the_day_moves_the_box(client, pool):
    h = login(client)
    w = client.get("/v1/round", headers=h).json()["cards"][0]["word"]
    answer(client, h, w, False, "wrong")
    s = answer(client, h, w, True, "manual")  # an override still fixes the round score
    assert s["score"] == 1
    with pool.connection() as c:
        assert c.execute("SELECT box FROM cards WHERE word = %s", (w,)).fetchone()["box"] == 0


def test_word_outside_the_round_is_refused(client):
    h = login(client)
    r = client.post("/v1/answers", headers=h, json={"word": DECK[150].hanzi, "ok": True, "verdict": "correct"})
    assert r.status_code == 409


def test_another_round_skips_words_already_answered_today(client):
    h = login(client)
    first = [c["word"] for c in client.get("/v1/round", headers=h).json()["cards"]]
    for w in first:
        answer(client, h, w)
    r2 = client.post("/v1/round", headers=h).json()
    assert r2["round"] == 2 and r2["answered"] == 0
    assert not set(first) & {c["word"] for c in r2["cards"]}
    assert client.get("/v1/round", headers=h).json()["round"] == 2


def test_schedules_are_per_user(client, pool):
    a, b = login(client, "a@example.com"), login(client, "b@example.com")
    wa = client.get("/v1/round", headers=a).json()["cards"][0]["word"]
    answer(client, a, wa)
    rb = client.get("/v1/round", headers=b).json()
    assert rb["answered"] == 0 and rb["cards"][0]["new"]
    assert client.get("/v1/me", headers=a).json()["stats"]["learned"] == 1
    assert client.get("/v1/me", headers=b).json()["stats"]["learned"] == 0


def test_due_reviews_come_before_new_words(client, pool):
    h = login(client)
    uid = client.get("/v1/me", headers=h).json()["user"]["id"]
    with pool.connection() as c:
        c.execute("INSERT INTO cards (user_id, word, box, due, seen, correct) VALUES (%s, %s, 2, %s, 2, 2)",
                  (uid, DECK[100].hanzi, date.today() - timedelta(days=2)))
    r = client.get("/v1/round", headers=h).json()
    assert r["cards"][0]["word"] == DECK[100].hanzi and not r["cards"][0]["new"]
    assert r["cards"][0]["box"] == 2


def test_settings_change_round_size_and_validate(client):
    h = login(client)
    r = client.patch("/v1/me", headers=h, json={"daily_goal": 5, "strict_tones": True, "timezone": "Asia/Shanghai"})
    assert r.status_code == 200 and r.json()["user"]["daily_goal"] == 5
    assert client.post("/v1/round", headers=h).json()["total"] == 5
    assert client.patch("/v1/me", headers=h, json={"timezone": "Mars/Base"}).status_code == 422
    assert client.patch("/v1/me", headers=h, json={"daily_goal": 500}).status_code == 422
    assert client.patch("/v1/me", headers=h, json={"email": "x@y.z"}).status_code == 422


def test_user_today_uses_the_time_zone():
    utc_evening = datetime(2026, 1, 1, 20, 0, tzinfo=ZoneInfo("UTC"))
    assert schedule.user_today("Asia/Shanghai", utc_evening) == date(2026, 1, 2)
    assert schedule.user_today("America/New_York", utc_evening) == date(2026, 1, 1)
    assert schedule.user_today("Not/AZone", utc_evening) == date(2026, 1, 1)


def test_streak_counts_consecutive_days(client, pool):
    h = login(client)
    uid = client.get("/v1/me", headers=h).json()["user"]["id"]
    rid = None
    with pool.connection() as c:
        rid = c.execute("INSERT INTO rounds (user_id, day, n, words) VALUES (%s, %s, 1, '{}') RETURNING id",
                        (uid, date.today() - timedelta(days=5))).fetchone()["id"]
        for back in (1, 2, 3, 5):
            c.execute("INSERT INTO answers (user_id, round_id, day, word, ok, verdict) VALUES (%s,%s,%s,'贵',true,'x')",
                      (uid, rid, date.today() - timedelta(days=back)))
    assert client.get("/v1/me", headers=h).json()["stats"]["streak"] == 3


def test_words_page_lists_the_deck_with_progress(client):
    h = login(client)
    w = client.get("/v1/round", headers=h).json()["cards"][0]["word"]
    answer(client, h, w)
    data = client.get("/v1/words", headers=h).json()
    assert len(data["words"]) == len(DECK)
    first = next(x for x in data["words"] if x["word"] == w)
    assert first["box"] == 1 and first["seen"] == 1


# ---------------------------------------------------------------- answer checker

def check(client, h, word, body):
    return client.post("/v1/answers/check", params={"word": word}, headers=h, content=body)


def test_check_returns_the_verdict(client, recognizer):
    h = login(client)
    recognizer.text = "鬼。"
    r = check(client, h, "贵", pcm()).json()
    assert r["verdict"] == "tone" and r["heard_pinyin"] == "gui3" and r["text"] == "鬼。"
    recognizer.text = "跪。"
    assert check(client, h, "贵", pcm()).json()["verdict"] == "correct"


def test_check_does_not_record_anything(client, recognizer, pool):
    h = login(client)
    recognizer.text = "贵"
    check(client, h, "贵", pcm())
    with pool.connection() as c:
        assert c.execute("SELECT COUNT(*) AS n FROM answers").fetchone()["n"] == 0


def test_check_silence_skips_the_model(client, recognizer):
    h = login(client)
    assert check(client, h, "贵", pcm(amp=0.0)).json()["verdict"] == "silent"
    assert recognizer.calls == 0


def test_check_audio_limits(client):
    h = login(client)
    assert check(client, h, "贵", pcm(0.05)).status_code == 400
    assert check(client, h, "贵", pcm(13)).status_code == 413
    assert check(client, h, "不是词", pcm()).status_code == 404
    assert client.post("/v1/answers/check", params={"word": "贵"}, content=pcm()).status_code == 401


def test_json_bodies_are_size_capped(client):
    h = login(client)
    big = b"{" + b" " * 20000 + b"}"
    r = client.post("/v1/answers", headers={**h, "Content-Type": "application/json"}, content=big)
    assert r.status_code == 413
