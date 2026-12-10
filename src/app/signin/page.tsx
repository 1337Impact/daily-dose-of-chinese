import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import Logo, { Seal } from "@/components/Logo";
import GoogleButton from "@/components/auth/GoogleButton";
import SignInError from "@/components/auth/SignInError";
import { devLoginEnabled } from "@/lib/server/auth-config";
import "./signin.css";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in with Google to keep your daily words and schedule on every device.",
  robots: { index: false },
};

export default function SignIn() {
  return (
    <div className="signin-page">
      <header className="signin-head"><Logo /></header>
      <main className="signin-card">
        <Seal size={56} />
        <h1>Sign in to start today&apos;s ten</h1>
        <p className="signin-lead">Your words, schedule and streak are saved to your account, so you can practise on any device.</p>
        <Suspense fallback={null}>
          <SignInError />
        </Suspense>
        <Suspense fallback={<span className="btn google-btn">Continue with Google</span>}>
          <GoogleButton />
        </Suspense>
        {devLoginEnabled() && (
          <form action="/api/auth/dev" method="post" className="dev-login">
            <input type="hidden" name="email" value="learner@example.com" />
            <button className="btn btn-ghost" type="submit" data-testid="dev-login">Continue as a test learner</button>
            <small>Development only: this button never appears in production.</small>
          </form>
        )}
        <p className="signin-legal">
          We only ask Google for your name, email and picture. By continuing you agree to the{" "}
          <Link href="/terms">terms</Link> and <Link href="/privacy">privacy policy</Link>. Your voice is never stored.
        </p>
      </main>
    </div>
  );
}
