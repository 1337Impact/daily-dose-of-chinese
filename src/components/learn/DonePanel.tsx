import Link from "next/link";
import type { Round, Stats } from "@/lib/client-api";
import { IArrow, ICheck, IX } from "../Icons";

export default function DonePanel({ round, stats, onAnother, message }: { round: Round; stats: Stats | null; onAnother: () => void; message?: string }) {
  const pct = round.total ? round.score / round.total : 0;
  const title = round.total === 0 ? "You have met every word" : pct === 1 ? "Perfect round. 太棒了!" : pct >= 0.7 ? "Nice work" : "Done. Every miss is tomorrow's easy win";
  return (
    <section className="done" data-testid="done">
      <h1>{title}</h1>
      <div className="done-score">{round.score}/{round.total}</div>
      {stats && (
        <p className="done-stats">
          {stats.streak > 0 && <>{stats.streak} {stats.streak === 1 ? "day" : "days"} in a row · </>}
          {stats.learned} of {stats.deck} words met · {stats.mastered} mastered
        </p>
      )}
      {message && <p className="notice">{message}</p>}
      <ul className="results">
        {round.cards.map((c) => (
          <li key={c.word} className={c.result?.ok ? "ok" : "miss"}>
            <span className="res-icon">{c.result?.ok ? <ICheck size={16} /> : <IX size={16} />}</span>
            <span className="hz res-hz">{c.word}</span>
            <span className="res-py">{c.pinyin}</span>
            <span className="res-mean">{c.meaning}</span>
          </li>
        ))}
      </ul>
      <div className="done-actions">
        <button className="btn btn-seal" onClick={onAnother} data-testid="another">Another round <IArrow /></button>
        <Link className="btn btn-ghost" href="/app/words">See all your words</Link>
      </div>
      <p className="hint">Words you got right come back in 1, 3, 7, 14, 30 days. Missed words come back tomorrow.</p>
    </section>
  );
}
