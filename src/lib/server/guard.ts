import "server-only";
import { SITE_URL } from "@/lib/site";

// Cross-site request forgery guard for anything that changes state. Browsers send Origin with every
// POST, PATCH and DELETE; we only accept our own. (The session cookie is SameSite=Lax as well.)

export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  const own = new URL(req.url).origin;
  if (origin) return origin === own || origin === new URL(SITE_URL).origin;
  return req.headers.get("sec-fetch-site") === "same-origin";
}
