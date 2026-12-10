// Typed calls to our own /api/v1 routes, which forward to the API with the session cookie.

export type Verdict = "correct" | "tone" | "wrong" | "silent" | "revealed" | "manual";
export type Result = { ok: boolean; verdict: Verdict; heard: string };
export type Card = {
  word: string; pinyin: string; meaning: string; level: number; new: boolean; box: number; result: Result | null;
};
export type Round = { day: string; round: number; cards: Card[]; total: number; answered: number; score: number };
export type User = {
  id: string; email: string; name: string | null; picture: string | null; timezone: string;
  daily_goal: number; strict_tones: boolean; auto_next: boolean;
};
export type Stats = { deck: number; learned: number; mastered: number; due: number; streak: number };
export type Me = { user: User; stats: Stats; session: { expires_at: string } };
export type Check = { text: string; verdict: Verdict; heard_pinyin: string; ms: number };
export type WordRow = {
  word: string; pinyin: string; meaning: string; level: number; box: number | null; due: string | null; seen: number; correct: number;
};

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public retryAfter = 0) {
    super(message);
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api/v1/${path}`, { ...init, cache: "no-store" });
  } catch {
    throw new ApiError(0, "network", "You seem to be offline. Check your connection and try again.");
  }
  const body = await r.json().catch(() => ({}));
  if (r.status === 401) {
    const next = window.location.pathname;
    // a full navigation on purpose: it drops every bit of in-memory state from the ended session
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/signin?expired=1&next=${encodeURIComponent(next)}`);
    throw new ApiError(401, "signed_out", "Your session ended.");
  }
  if (!r.ok) throw new ApiError(r.status, body.code ?? "error", body.error ?? "Something went wrong.", Number(r.headers.get("retry-after") || 0));
  return body as T;
}

export const sendJson = (method: string, data: unknown): RequestInit => ({
  method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
});
