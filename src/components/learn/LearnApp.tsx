"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, sendJson, type Check, type Me, type Result, type Round } from "@/lib/client-api";
import { markPinyin } from "@/lib/pinyin";
import { useListener } from "./useListener";
import AppHeader from "./AppHeader";
import FlashCard from "./FlashCard";
import DonePanel from "./DonePanel";
import SettingsDialog from "./SettingsDialog";
import { ICheck, IMic, IMicOff, IPlay, IX } from "../Icons";

type Phase = "loading" | "ready" | "front" | "checking" | "back" | "saving" | "done";
type Tone = "" | "ok" | "tone" | "miss";
type Status = { text: string; tone: Tone; heard?: { text: string; pinyin: string } };

const SENS_KEY = "dd-mic-sensitivity";

function readSensitivity(): number {
  try {
    const v = Number(localStorage.getItem(SENS_KEY));
    return v >= 1.5 && v <= 6 ? v : 3;
  } catch {
    return 3;
  }
}

export default function LearnApp() {
  const [me, setMe] = useState<Me | null>(null);
  const [round, setRound] = useState<Round | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [idx, setIdx] = useState(0);
  const [pending, setPending] = useState<Result | null>(null);
  const [status, setStatus] = useState<Status>({ text: "", tone: "" });
  const [micOn, setMicOn] = useState(true);
  const [hasAttempt, setHasAttempt] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // the settings dialog only renders after the account loads, so reading storage here never mismatches the server HTML
  const [sensitivity, setSensitivity] = useState(() => (typeof window === "undefined" ? 3 : readSensitivity()));
  const lastAudio = useRef<Float32Array | null>(null);
  const lastHeard = useRef("");
  const autoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const phaseRef = useRef<Phase>("loading");

  const go = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  }, []);

  const card = round && idx < round.cards.length ? round.cards[idx] : null;

  // ---------------------------------------------------------------- loading
  useEffect(() => {
    (async () => {
      try {
        let m = await api<Me>("me");
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (tz && tz !== m.user.timezone) {
          // the day rolls over at midnight where you are, so keep the account's time zone in step
          const r = await api<{ user: Me["user"] }>("me", sendJson("PATCH", { timezone: tz })).catch(() => null);
          if (r) m = { ...m, user: r.user };
        }
        const rd = await api<Round>("round");
        setMe(m);
        setRound(rd);
        go(rd.answered >= rd.total ? "done" : "ready");
      } catch (e) {
        if (!(e instanceof ApiError && e.status === 401)) setFatal(e instanceof Error ? e.message : "Could not load your words.");
      }
    })();
  }, [go]);

  const refreshStats = useCallback(async () => {
    try {
      setMe(await api<Me>("me"));
    } catch {
      /* stats are decoration; the round still works */
    }
  }, []);

  // ---------------------------------------------------------------- card flow
  const showCard = useCallback((i: number) => {
    if (autoTimer.current) clearTimeout(autoTimer.current);
    setIdx(i);
    setPending(null);
    setHasAttempt(false);
    lastAudio.current = null;
    lastHeard.current = "";
    setStatus({ text: "", tone: "" });
    go("front");
  }, [go]);

  const reveal = useCallback((result: Result, s?: Status) => {
    if (autoTimer.current) clearTimeout(autoTimer.current);
    setPending(result);
    if (s) setStatus(s);
    go("back");
  }, [go]);

  const next = useCallback(async () => {
    if (phaseRef.current !== "back" || !round || !pending) return;
    if (autoTimer.current) clearTimeout(autoTimer.current);
    const c = round.cards[idx];
    go("saving");
    try {
      const r = await api<Round>("answers", sendJson("POST", { word: c.word, ok: pending.ok, verdict: pending.verdict, heard: pending.heard.slice(0, 200) }));
      setRound(r);
      const n = r.cards.findIndex((x) => !x.result);
      if (n < 0) {
        go("done");
        refreshStats();
      } else showCard(n);
    } catch (e) {
      go("back");
      setStatus({ text: `Couldn't save: ${e instanceof Error ? e.message : "try again"}`, tone: "miss" });
    }
  }, [round, idx, pending, go, showCard, refreshStats]);

  const nextRef = useRef(next);
  useEffect(() => {
    nextRef.current = next;
  }, [next]);

  const onUtterance = useCallback(async (pcm: Float32Array) => {
    if (phaseRef.current !== "front" || !card) return;
    go("checking");
    lastAudio.current = pcm;
    setHasAttempt(true);
    setStatus((s) => ({ text: "Checking…", tone: "", heard: s.heard }));
    let r: Check;
    try {
      r = await api<Check>(`answers/check?word=${encodeURIComponent(card.word)}`, {
        method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: new Blob([pcm.buffer as ArrayBuffer]),
      });
    } catch (e) {
      go("front");
      const wait = e instanceof ApiError && e.retryAfter ? ` (try again in ${e.retryAfter}s)` : "";
      setStatus({ text: `${e instanceof Error ? e.message : "Recognition failed"}${wait}`, tone: "miss" });
      return;
    }
    if ((phaseRef.current as Phase) !== "checking") return; // the card moved on while we waited
    const heard = r.text ? { text: r.text, pinyin: markPinyin(r.heard_pinyin) } : undefined;
    const strict = me?.user.strict_tones ?? false;
    if (r.verdict === "silent") {
      go("front");
      setStatus({ text: "Didn't catch that. Say it again.", tone: "" });
    } else if (r.verdict === "correct" || (r.verdict === "tone" && !strict)) {
      const toneOff = r.verdict === "tone";
      reveal({ ok: true, verdict: r.verdict, heard: r.text },
        { text: toneOff ? "Right sounds. Check the tone." : "Correct!", tone: toneOff ? "tone" : "ok", heard });
      if (me?.user.auto_next ?? true) autoTimer.current = setTimeout(() => nextRef.current(), toneOff ? 3200 : 1700);
    } else {
      go("front");
      lastHeard.current = r.text;
      setStatus({
        text: r.verdict === "tone" ? "Close: a tone is off. Try again." : "Not quite. Try again, or press Space to reveal.",
        tone: r.verdict === "tone" ? "tone" : "miss",
        heard,
      });
    }
  }, [card, me, go, reveal]);

  const { state: micState, speaking, start: startMic, setListening, play, bindLevel } = useListener({ sensitivity, onUtterance });
  useEffect(() => {
    setListening(micOn && phase === "front");
  }, [micOn, phase, setListening]);

  const giveUp = useCallback(() => {
    if (phaseRef.current !== "front") return;
    reveal({ ok: false, verdict: "revealed", heard: lastHeard.current }, { text: "Here it is. It comes back tomorrow.", tone: "miss" });
  }, [reveal]);

  const override = useCallback((ok: boolean) => {
    if (phaseRef.current !== "back" || !pending) return;
    if (autoTimer.current) clearTimeout(autoTimer.current);
    setPending({ ...pending, ok, verdict: "manual" });
    setStatus((s) => ({ ...s, text: ok ? "Marked as right" : "Marked as missed", tone: ok ? "ok" : "miss" }));
  }, [pending]);

  const begin = useCallback(async () => {
    if (!round) return;
    await startMic();
    const n = round.cards.findIndex((x) => !x.result);
    if (n < 0) go("done");
    else showCard(n);
  }, [round, startMic, go, showCard]);

  const anotherRound = useCallback(async () => {
    go("loading");
    try {
      const r = await api<Round>("round", { method: "POST" });
      setRound(r);
      if (r.total === 0) go("done");
      else if (micState === "on") showCard(0);
      else go("ready");
    } catch (e) {
      go("done");
      setStatus({ text: e instanceof Error ? e.message : "Could not start a new round", tone: "miss" });
    }
  }, [go, micState, showCard]);

  // ---------------------------------------------------------------- keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (settingsOpen || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && ["INPUT", "SELECT", "TEXTAREA"].includes(t.tagName)) return;
      const k = e.key;
      const p = phaseRef.current;
      if (p === "front" && (k === " " || k === "ArrowDown")) {
        e.preventDefault();
        giveUp();
      } else if (p === "back" && (k === " " || k === "ArrowRight" || k === "Enter")) {
        e.preventDefault();
        next();
      } else if (p === "back" && k === "1") override(true);
      else if (p === "back" && k === "2") override(false);
      else if ((k === "p" || k === "P") && lastAudio.current) play(lastAudio.current);
      else if (k === "m" || k === "M") setMicOn((v) => !v);
      else if (p === "ready" && k === "Enter") begin();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [settingsOpen, giveUp, next, override, play, begin]);

  // ---------------------------------------------------------------- render
  if (fatal) {
    return (
      <div className="learn">
        <AppHeader me={null} onSettings={() => {}} />
        <main className="learn-main"><p className="notice" role="alert">{fatal}</p></main>
      </div>
    );
  }

  const cards = round?.cards ?? [];
  const results = cards.map((c, i) => (i === idx && pending && (phase === "back" || phase === "saving") ? pending : c.result));
  const answered = results.filter(Boolean).length;
  const score = results.filter((r) => r?.ok).length;
  const micLabel = micState === "denied" ? "Microphone blocked" : micOn ? "Mute microphone (M)" : "Unmute microphone (M)";

  return (
    <div className="learn">
      <AppHeader me={me} onSettings={() => setSettingsOpen(true)} />
      <main className="learn-main">
        <div className="round-bar">
          <span className="round-label">{round && round.round > 1 ? `Round ${round.round} today` : "Today's words"}</span>
          <span className="score" data-testid="score" aria-label={`${score} right out of ${answered} answered`}>
            {score}/{answered}
          </span>
        </div>
        <div className="dots" aria-hidden>
          {cards.map((c, i) => {
            const r = results[i];
            const cls = r ? (r.ok ? "ok" : "miss") : i === idx && phase !== "done" && phase !== "ready" ? "cur" : "";
            return <i key={c.word} className={cls} />;
          })}
        </div>

        {phase === "loading" && <div className="card-skeleton" aria-busy="true" aria-label="Loading your words" />}

        {phase === "ready" && round && (
          <section className="ready-panel">
            <h1>{round.answered ? `Welcome back. ${round.total - round.answered} to go.` : `${round.total} words for today`}</h1>
            <p>
              Each card shows a word in hanzi. Say it out loud and the app will check it. Your browser will ask to use the
              microphone the first time.
            </p>
            <button className="btn btn-seal" onClick={begin} data-testid="start">
              <IMic /> {round.answered ? "Continue" : "Start"}
            </button>
            <p className="hint">Keys: <kbd>Space</kbd> reveal or next, <kbd>1</kbd>/<kbd>2</kbd> right or missed, <kbd>P</kbd> replay your try, <kbd>M</kbd> mute.</p>
          </section>
        )}

        {card && ["front", "checking", "back", "saving"].includes(phase) && (
          <>
            <FlashCard card={card} revealed={phase === "back" || phase === "saving"} tone={phase === "back" || phase === "saving" ? (pending?.ok ? (pending.verdict === "tone" ? "tone" : "ok") : "miss") : ""} />

            <div className="listen">
              <button
                ref={bindLevel}
                className={`mic ${micOn && micState === "on" ? "" : "off"} ${speaking ? "speaking" : ""} ${phase === "checking" ? "busy" : ""}`}
                onClick={async () => {
                  if (micState !== "on") {
                    if (await startMic()) setMicOn(true);
                  } else setMicOn((v) => !v);
                }}
                aria-label={micLabel}
                aria-pressed={micOn}
                title={micLabel}
                data-testid="mic"
              >
                <span className="mic-level" />
                {micOn && micState !== "denied" ? <IMic size={22} /> : <IMicOff size={22} />}
              </button>
              <div className="listen-text" aria-live="polite">
                <div className={`status ${status.tone}`} data-testid="status">
                  {status.text || (micState === "denied"
                    ? "Microphone blocked. Allow it in your browser's site settings, or press Space to reveal."
                    : !micOn ? "Microphone off. Press Space to reveal." : speaking ? "Listening…" : "Say it…")}
                </div>
                {status.heard && (
                  <div className="heard" data-testid="heard">
                    Heard <b className="hz">{status.heard.text}</b>{status.heard.pinyin && ` · ${status.heard.pinyin}`}
                  </div>
                )}
              </div>
              {hasAttempt && (
                <button className="icon-btn" onClick={() => lastAudio.current && play(lastAudio.current)} title="Play your last try (P)" aria-label="Play your last try">
                  <IPlay />
                </button>
              )}
            </div>

            {phase === "front" || phase === "checking" ? (
              <div className="actions center">
                <button className="btn btn-ghost btn-sm" onClick={giveUp} disabled={phase === "checking"} data-testid="reveal">
                  Reveal <kbd>Space</kbd>
                </button>
              </div>
            ) : (
              <div className="actions">
                <button className={`btn btn-ghost btn-sm ${pending && !pending.ok ? "selected" : ""}`} onClick={() => override(false)} data-testid="mark-missed">
                  <IX size={16} /> Missed it <kbd>2</kbd>
                </button>
                <button className={`btn btn-ghost btn-sm ${pending?.ok ? "selected" : ""}`} onClick={() => override(true)} data-testid="mark-right">
                  <ICheck size={16} /> Got it <kbd>1</kbd>
                </button>
                <button className="btn btn-primary" onClick={next} disabled={phase === "saving"} data-testid="next">
                  Next <kbd>Space</kbd>
                </button>
              </div>
            )}
          </>
        )}

        {phase === "done" && round && (
          <DonePanel round={round} stats={me?.stats ?? null} onAnother={anotherRound} message={status.tone === "miss" ? status.text : ""} />
        )}
      </main>

      {me && (
        <SettingsDialog
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          user={me.user}
          onSaved={(user) => setMe({ ...me, user })}
          sensitivity={sensitivity}
          onSensitivity={(v) => {
            setSensitivity(v);
            try {
              localStorage.setItem(SENS_KEY, String(v));
            } catch {
              /* private mode: the setting lasts for this visit */
            }
          }}
        />
      )}
    </div>
  );
}
