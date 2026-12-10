"use client";

import { useEffect, useState } from "react";
import { ICheck, IMic } from "../Icons";

// A looping, self-playing preview of one card: shown, heard, flipped. Static under reduced motion.

const DEMO = [
  { hz: "贵", py: "guì", meaning: "expensive", heard: "跪", heardPy: "guì", tone: false },
  { hz: "没关系", py: "méi guān xi", meaning: "it's ok; never mind", heard: "没关系", heardPy: "méi guān xì", tone: false },
  { hz: "想", py: "xiǎng", meaning: "want to; think; miss", heard: "香", heardPy: "xiāng", tone: true },
  { hz: "知道", py: "zhī dao", meaning: "to know (a fact)", heard: "知道", heardPy: "zhī dào", tone: false },
];
const STEPS = ["front", "listening", "back"] as const;
const STEP_MS = [1600, 1400, 2600];

export default function HeroDemo() {
  const [i, setI] = useState(0);
  const [step, setStep] = useState(0);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (reduced) return;
    const t = setTimeout(() => {
      if (step < STEPS.length - 1) setStep(step + 1);
      else {
        setStep(0);
        setI((i + 1) % DEMO.length);
      }
    }, STEP_MS[step]);
    return () => clearTimeout(t);
  }, [i, step, reduced]);

  const w = DEMO[i];
  const phase = reduced ? "back" : STEPS[step];
  const score = (reduced ? 0 : i) + 5;
  return (
    <div className="demo" aria-label="A preview of a flashcard being answered out loud" role="img">
      <div className="demo-top">
        <span className="chip">Today</span>
        <span className="demo-score">{phase === "back" ? score + 1 : score}/{phase === "back" ? score + 1 : score}</span>
      </div>
      <div className={`demo-card ${phase === "back" ? (w.tone ? "tone" : "ok") : ""}`}>
        <span className="chip"><span className="ring" />New card</span>
        <div className="demo-hz hz">{w.hz}</div>
        <div className={`demo-back ${phase === "back" ? "show" : ""}`}>
          <div className="demo-py">{w.py}</div>
          <div className="demo-mean">{w.meaning}</div>
        </div>
      </div>
      <div className="demo-listen">
        <span className={`demo-mic ${phase === "listening" ? "on" : ""}`}><IMic size={18} /></span>
        <span className="demo-status">
          {phase === "front" && "Say it…"}
          {phase === "listening" && "Listening…"}
          {phase === "back" && (
            <>
              <b className={w.tone ? "t-tone" : "t-ok"}>{w.tone ? "Right sounds, check the tone" : <><ICheck size={15} /> Correct</>}</b>
              <span className="demo-heard">Heard <span className="hz">{w.heard}</span> · {w.heardPy}</span>
            </>
          )}
        </span>
      </div>
    </div>
  );
}
