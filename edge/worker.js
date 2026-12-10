// daily-dose-api: the API's permanent public address on workers.dev.
//
// The API runs on a home machine behind a Cloudflare quick tunnel whose URL changes on restart; the API pushes
// the current URL into the TUNNEL_URL secret (backend/app/tunnel.py). This Worker forwards to it, but only
// requests that carry the shared X-Proxy-Key, so the rest of the internet never reaches the home machine.
// Secrets: TUNNEL_URL (pushed by the API), PROXY_KEY (set by scripts/edge-deploy.ts).

const ALLOWED = /^\/(health|v1\/[a-z0-9/_-]*)$/;
const DROP = ["cf-connecting-ip", "cf-ipcountry", "cf-ray", "cf-visitor", "cf-worker", "x-forwarded-for",
  "x-forwarded-proto", "x-real-ip", "forwarded"];

function json(status, error, code, extra = {}) {
  return new Response(JSON.stringify({ error, code }), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...extra },
  });
}

function sameKey(a, b) {
  // constant-time compare of two strings
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const worker = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!ALLOWED.test(url.pathname)) return json(404, "Not found.", "not_found");
    if (url.pathname !== "/health" && !sameKey(request.headers.get("x-proxy-key") || "", env.PROXY_KEY || "")) {
      return json(403, "This API only answers the Daily Dose of Chinese web app.", "forbidden");
    }
    const upstream = (env.TUNNEL_URL || "").replace(/\/+$/, "");
    if (!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(upstream)) {
      return json(503, "The API is offline right now. Try again in a minute.", "offline", { "retry-after": "30" });
    }
    const headers = new Headers(request.headers);
    for (const k of DROP) headers.delete(k);
    const hasBody = !["GET", "HEAD"].includes(request.method);
    let resp;
    try {
      resp = await fetch(upstream + url.pathname + url.search, {
        method: request.method,
        headers,
        body: hasBody ? request.body : undefined,
        redirect: "manual",
      });
    } catch {
      return json(502, "The API is not reachable right now. Try again in a minute.", "unreachable", { "retry-after": "30" });
    }
    if ([502, 530, 1033].includes(resp.status) && !(resp.headers.get("content-type") || "").includes("json")) {
      return json(502, "The API is not reachable right now. Try again in a minute.", "unreachable", { "retry-after": "30" });
    }
    return resp;
  },
};

export default worker;
