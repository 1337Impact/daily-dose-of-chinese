import type { Card } from "@/lib/client-api";

export default function FlashCard({ card, revealed, tone }: { card: Card; revealed: boolean; tone: "" | "ok" | "tone" | "miss" }) {
  return (
    <article className={`flash ${revealed ? "revealed" : ""} ${tone}`} data-testid="card" aria-live="polite">
      <span className={`chip ${card.new ? "" : "review"}`}>
        <span className="ring" />
        {card.new ? "New card" : `Review · box ${card.box}`}
      </span>
      <div className="flash-hz hz" lang="zh-CN" data-testid="hanzi">{card.word}</div>
      <div className="flash-back" aria-hidden={!revealed}>
        <div className="flash-py" data-testid="pinyin">{card.pinyin}</div>
        <div className="flash-mean">{card.meaning}</div>
      </div>
    </article>
  );
}
