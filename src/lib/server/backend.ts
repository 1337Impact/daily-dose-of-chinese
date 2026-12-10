import "server-only";

// The only way this app reaches the API. Every call carries the shared proxy key; signed-in calls also
// carry the user's session token from the httpOnly cookie. Neither ever reaches the browser.

const BACKEND_URL = (process.env.BACKEND_URL || "http://127.0.0.1:8106").replace(/\/$/, "");

type CallOptions = {
  method?: string;
  token?: string | null;
  body?: BodyInit | null;
  contentType?: string;
  clientIp?: string | null;
  userAgent?: string | null;
  timeoutMs?: number;
};

export async function callBackend(path: string, opts: CallOptions = {}): Promise<Response> {
  const key = process.env.BACKEND_PROXY_KEY;
  if (!key) return json(503, { error: "The app is not connected to its API (BACKEND_PROXY_KEY is missing).", code: "misconfigured" });
  const headers: Record<string, string> = { "X-Proxy-Key": key, Accept: "application/json" };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.contentType) headers["Content-Type"] = opts.contentType;
  if (opts.clientIp) headers["X-Client-IP"] = opts.clientIp;
  if (opts.userAgent) headers["X-Client-UA"] = opts.userAgent.slice(0, 300);
  try {
    return await fetch(BACKEND_URL + path, {
      method: opts.method ?? "GET",
      headers,
      body: opts.body ?? undefined,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(opts.timeoutMs ?? 20000),
    });
  } catch (e) {
    const timedOut = e instanceof Error && e.name === "TimeoutError";
    return json(timedOut ? 504 : 502, {
      error: timedOut ? "The API took too long to answer." : "The API is not reachable right now. Try again in a minute.",
      code: "unreachable",
    });
  }
}

export function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers } });
}

/** The visitor's IP as Vercel (or any proxy in front of us) reports it. */
export function clientIp(req: Request): string | null {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip");
}
