import { connection, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { challenge, randomToken } from "@/lib/pkce";
import { safeNext } from "@/lib/safe-next";
import { REDIRECT_PATH } from "@/lib/server/auth-config";
import { OAUTH_COOKIE, SECURE } from "@/lib/server/session";
import { SITE_URL } from "@/lib/site";

// Step 1 of Google sign-in: remember a fresh state, nonce and PKCE verifier in a short-lived httpOnly
// cookie, then send the visitor to Google's consent screen.

export async function GET(req: Request) {
  await connection(); // every visit needs its own state, nonce and verifier: never prerender this
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return NextResponse.redirect(new URL("/signin?error=google_off", SITE_URL), 303);
  const next = safeNext(new URL(req.url).searchParams.get("next"));
  const state = randomToken();
  const nonce = randomToken();
  const verifier = randomToken(48);
  (await cookies()).set(OAUTH_COOKIE, JSON.stringify({ state, nonce, verifier, next }), {
    httpOnly: true, secure: SECURE, sameSite: "lax", path: "/", maxAge: 600,
  });
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: SITE_URL + REDIRECT_PATH,
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce,
    code_challenge: await challenge(verifier),
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return NextResponse.redirect(url, 303);
}
