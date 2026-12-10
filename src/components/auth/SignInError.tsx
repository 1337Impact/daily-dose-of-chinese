"use client";

import { useSearchParams } from "next/navigation";

const MESSAGES: Record<string, string> = {
  denied: "Google sign-in was cancelled. Try again whenever you're ready.",
  state: "That sign-in link was already used or came from another tab. Please start again.",
  expired: "The sign-in took too long. Please start again.",
  failed: "Google couldn't confirm your account. Please try again.",
  offline: "Our server is not reachable right now. Try again in a minute.",
  rate_limited: "Too many sign-in attempts. Wait a few minutes and try again.",
  google_off: "Google sign-in isn't set up on this copy of the app yet.",
};

export default function SignInError() {
  const params = useSearchParams();
  const code = params.get("error");
  const expired = params.get("expired");
  if (code) return <p className="notice" role="alert">{MESSAGES[code] ?? MESSAGES.failed}</p>;
  if (expired) return <p className="notice" role="status">Your session ended. Sign in again to keep going.</p>;
  return null;
}
