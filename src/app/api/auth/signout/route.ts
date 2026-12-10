import { NextResponse } from "next/server";
import { callBackend, clientIp } from "@/lib/server/backend";
import { sameOrigin } from "@/lib/server/guard";
import { clearSession, sessionToken } from "@/lib/server/session";
import { SITE_URL } from "@/lib/site";

// Ends the session on the API (so the token stops working everywhere at once) and drops the cookie.
// `all=1` signs out every device.

export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response("Forbidden", { status: 403 });
  const form = await req.formData().catch(() => null);
  const all = form?.get("all") === "1";
  const token = await sessionToken();
  if (token) {
    await callBackend(all ? "/v1/auth/logout-all" : "/v1/auth/logout", { method: "POST", token, clientIp: clientIp(req) });
  }
  await clearSession();
  const to = form?.get("to") === "deleted" ? "/?deleted=1" : "/";
  return NextResponse.redirect(new URL(to, SITE_URL), 303);
}
