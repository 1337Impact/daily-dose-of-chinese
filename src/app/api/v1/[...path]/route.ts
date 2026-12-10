import { callBackend, clientIp, json } from "@/lib/server/backend";
import { sameOrigin } from "@/lib/server/guard";
import { clearSession, sessionToken } from "@/lib/server/session";

// The browser's door to the API. Only the routes listed here pass, the session token is added from the
// httpOnly cookie, and state-changing calls must come from this site.

const ROUTES: Record<string, string[]> = {
  GET: ["me", "me/export", "round", "words"],
  POST: ["round", "answers", "answers/check"],
  PATCH: ["me"],
  DELETE: ["me"],
};
const AUDIO_LIMIT = 16000 * 4 * 12;
const JSON_LIMIT = 16 * 1024;

type Ctx = { params: Promise<{ path: string[] }> };

async function forward(req: Request, ctx: Ctx): Promise<Response> {
  const path = (await ctx.params).path.join("/");
  if (!ROUTES[req.method]?.includes(path)) return json(404, { error: "Not found.", code: "not_found" });
  if (req.method !== "GET" && !sameOrigin(req)) return json(403, { error: "Forbidden.", code: "forbidden" });
  const token = await sessionToken();
  if (!token) return json(401, { error: "Sign in to continue.", code: "signed_out" });

  const audio = path === "answers/check";
  let body: ArrayBuffer | string | null = null;
  if (req.method !== "GET" && req.method !== "DELETE") {
    const limit = audio ? AUDIO_LIMIT : JSON_LIMIT;
    if (Number(req.headers.get("content-length") || 0) > limit) return json(413, { error: "Too large.", code: "too_large" });
    body = audio ? await req.arrayBuffer() : await req.text();
    const size = typeof body === "string" ? body.length : body.byteLength;
    if (size > limit) return json(413, { error: "Too large.", code: "too_large" });
  }
  const search = audio ? `?word=${encodeURIComponent(new URL(req.url).searchParams.get("word") ?? "")}` : "";
  const r = await callBackend(`/v1/${path}${search}`, {
    method: req.method,
    token,
    body,
    contentType: body === null ? undefined : audio ? "application/octet-stream" : "application/json",
    clientIp: clientIp(req),
  });
  if (r.status === 401) await clearSession();
  const headers: Record<string, string> = { "Content-Type": "application/json", "Cache-Control": "no-store" };
  for (const h of ["retry-after", "content-disposition"]) {
    const v = r.headers.get(h);
    if (v) headers[h] = v;
  }
  return new Response(await r.text(), { status: r.status, headers });
}

export const GET = forward;
export const POST = forward;
export const PATCH = forward;
export const DELETE = forward;
