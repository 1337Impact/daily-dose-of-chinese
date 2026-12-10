// Where to go after signing in. Only same-site paths are allowed, so a crafted link can't bounce a
// freshly signed-in user to another site ("open redirect").

export function safeNext(raw: string | null | undefined, fallback = "/app"): string {
  if (!raw || raw.length > 200) return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\\]/.test(raw)) return fallback;
  try {
    const u = new URL(raw, "http://x.invalid");
    if (u.origin !== "http://x.invalid") return fallback;
    return u.pathname + u.search + u.hash;
  } catch {
    return fallback;
  }
}
