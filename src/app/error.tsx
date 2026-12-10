"use client";

import { useEffect } from "react";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="page-narrow" style={{ textAlign: "center", paddingTop: 80 }}>
      <h1>Something went wrong</h1>
      <p style={{ color: "var(--ink-2)" }}>Sorry about that. Try again, and if it keeps happening, reload the page.</p>
      <button className="btn btn-primary" onClick={reset}>Try again</button>
    </main>
  );
}
