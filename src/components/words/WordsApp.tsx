"use client";

import { useEffect, useMemo, useState } from "react";
import { api, type Me, type WordRow, type Stats } from "@/lib/client-api";
import AppHeader from "../learn/AppHeader";

type Filter = "all" | "learning" | "mastered" | "new";
const MASTERED = 4;

function stage(w: WordRow): Filter {
  if (w.box === null) return "new";
  return w.box >= MASTERED ? "mastered" : "learning";
}

export default function WordsApp() {
  const [me, setMe] = useState<Me | null>(null);
  const [words, setWords] = useState<WordRow[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  const [today, setToday] = useState("");

  useEffect(() => {
    Promise.all([api<Me>("me"), api<{ words: WordRow[]; stats: Stats }>("words")])
      .then(([m, w]) => {
        setMe(m);
        setWords(w.words);
        setStats(w.stats);
        // the local calendar day, which is the account's day (the app keeps the account's time zone in step)
        setToday(new Date().toLocaleDateString("sv-SE"));
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load your words"));
  }, []);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (words ?? []).filter((w) => (filter === "all" || stage(w) === filter) &&
      (!needle || w.word.includes(needle) || w.pinyin.toLowerCase().includes(needle) || w.meaning.toLowerCase().includes(needle)));
  }, [words, filter, q]);

  const counts = useMemo(() => {
    const c = { all: 0, learning: 0, mastered: 0, new: 0 };
    for (const w of words ?? []) {
      c.all++;
      c[stage(w)]++;
    }
    return c;
  }, [words]);

  return (
    <div className="learn">
      <AppHeader me={me} active="words" />
      <main className="words-main">
        <h1>Your words</h1>
        {stats && (
          <p className="words-sum">
            {stats.learned} met · {stats.mastered} mastered · {stats.due} due today · {stats.deck - stats.learned} still new
          </p>
        )}
        {error && <p className="notice" role="alert">{error}</p>}
        <div className="words-tools">
          <div className="seg" role="tablist" aria-label="Filter words">
            {(["all", "learning", "mastered", "new"] as Filter[]).map((f) => (
              <button key={f} role="tab" aria-selected={filter === f} className={filter === f ? "on" : ""} onClick={() => setFilter(f)}>
                {f[0].toUpperCase() + f.slice(1)} <small>{counts[f]}</small>
              </button>
            ))}
          </div>
          <input className="search" type="search" placeholder="Search hanzi, pinyin or meaning" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search words" />
        </div>
        {!words && !error && <div className="card-skeleton" aria-busy="true" />}
        <ul className="word-grid" data-testid="word-grid">
          {shown.map((w) => (
            <li key={w.word} className={`word ${stage(w)}`}>
              <span className="hz word-hz">{w.word}</span>
              <span className="word-py">{w.pinyin}</span>
              <span className="word-mean">{w.meaning}</span>
              <span className="word-meta">
                {w.box === null ? "New" : (
                  <>
                    <span className="boxes" aria-label={`Box ${w.box} of 7`}>
                      {Array.from({ length: 7 }, (_, i) => <i key={i} className={i < w.box! ? "on" : ""} />)}
                    </span>
                    {w.due && (w.due <= today ? "due today" : `next ${w.due}`)}
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
        {words && shown.length === 0 && <p className="hint">No words match.</p>}
      </main>
    </div>
  );
}
