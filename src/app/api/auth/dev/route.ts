import { NextResponse } from "next/server";
import { devLoginEnabled } from "@/lib/server/auth-config";
import { callBackend, clientIp } from "@/lib/server/backend";
import { sameOrigin } from "@/lib/server/guard";
import { setSession } from "@/lib/server/session";
import { SITE_URL } from "@/lib/site";

// Development and end-to-end tests only: sign in as a test learner without Google. Off unless DEV_LOGIN=1,
// never on a Vercel production deployment, and the API has its own switch that production refuses.

export async function POST(req: Request) {
  if (!devLoginEnabled()) return new Response("Not found", { status: 404 });
  if (!sameOrigin(req)) return new Response("Forbidden", { status: 403 });
  const form = await req.formData();
  const email = String(form.get("email") || "learner@example.com").slice(0, 200);
  const r = await callBackend("/v1/auth/dev", {
    method: "POST",
    contentType: "application/json",
    clientIp: clientIp(req),
    userAgent: req.headers.get("user-agent"),
    body: JSON.stringify({ email, name: "Test learner" }),
  });
  if (!r.ok) return NextResponse.redirect(new URL("/signin?error=failed", SITE_URL), 303);
  const { token, expires_at } = await r.json();
  await setSession(token, expires_at);
  return NextResponse.redirect(new URL("/app", SITE_URL), 303);
}
