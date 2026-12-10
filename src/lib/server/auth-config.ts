import "server-only";

/** Where Google sends people back. Register SITE_URL + this path on the OAuth client. */
export const REDIRECT_PATH = "/api/auth/google/callback";

/** "Continue as a test learner": development and end-to-end tests only, never on Vercel production. */
export function devLoginEnabled(): boolean {
  return process.env.DEV_LOGIN === "1" && process.env.VERCEL_ENV !== "production";
}
