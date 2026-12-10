import "server-only";
import { cookies } from "next/headers";
import { SITE_URL } from "@/lib/site";

// The session token lives in an httpOnly cookie: page scripts can't read it, so an injected script
// can't steal it. On https the __Host- prefix pins it to this exact host with Secure and Path=/.

export const SECURE = SITE_URL.startsWith("https://");
export const SESSION_COOKIE = SECURE ? "__Host-dd_session" : "dd_session";
export const OAUTH_COOKIE = SECURE ? "__Host-dd_oauth" : "dd_oauth";

export async function sessionToken(): Promise<string | null> {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

export async function setSession(token: string, expiresAt: string): Promise<void> {
  const expires = new Date(expiresAt);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, secure: SECURE, sameSite: "lax", path: "/", expires,
  });
}

export async function clearSession(): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, "", { httpOnly: true, secure: SECURE, sameSite: "lax", path: "/", maxAge: 0 });
}
