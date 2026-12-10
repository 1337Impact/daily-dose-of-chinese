import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { timingSafeEqual } from "node:crypto";
import { callBackend, clientIp } from "@/lib/server/backend";
import { OAUTH_COOKIE, setSession } from "@/lib/server/session";
import { safeNext } from "@/lib/safe-next";
import { SITE_URL } from "@/lib/site";
import { REDIRECT_PATH } from "@/lib/server/auth-config";

// Step 2: Google sends the visitor back with a one-time code. We check the state against the cookie
// (so nobody can push their own sign-in into your browser), then let the API exchange the code, verify
// Google's ID token and open a 30-day session. The session token goes into an httpOnly cookie.

type Pending = { state: string; nonce: string; verifier: string; next: string };

function fail(code: string) {
  return NextResponse.redirect(new URL(`/signin?error=${code}`, SITE_URL), 303);
}

function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const jar = await cookies();
  const raw = jar.get(OAUTH_COOKIE)?.value;
  jar.delete(OAUTH_COOKIE);
  if (params.get("error")) return fail("denied");
  let pending: Pending;
  try {
    pending = JSON.parse(raw ?? "");
  } catch {
    return fail("expired");
  }
  const code = params.get("code");
  const state = params.get("state");
  if (!code || !state || !pending?.state || !same(state, pending.state)) return fail("state");

  const r = await callBackend("/v1/auth/google", {
    method: "POST",
    contentType: "application/json",
    clientIp: clientIp(req),
    userAgent: req.headers.get("user-agent"),
    body: JSON.stringify({ code, code_verifier: pending.verifier, redirect_uri: SITE_URL + REDIRECT_PATH, nonce: pending.nonce }),
  });
  if (r.status === 429) return fail("rate_limited");
  if (!r.ok) return fail(r.status >= 500 ? "offline" : "failed");
  const { token, expires_at } = await r.json();
  await setSession(token, expires_at);
  return NextResponse.redirect(new URL(safeNext(pending.next), SITE_URL), 303);
}
