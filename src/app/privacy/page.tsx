import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { GITHUB_URL, LEGAL_UPDATED } from "@/lib/site";
import "../legal.css";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "What Daily Dose of Chinese keeps, what happens to your voice, who else sees what, and how to delete it all.",
  alternates: { canonical: "/privacy" },
};

const KEPT = [
  ["Your Google account basics", "Google's id for you, your email address, name and profile picture link", "To sign you in and show who is signed in"],
  ["Your settings", "Time zone, cards per day, strict tones, auto-advance", "To build your daily rounds"],
  ["Your learning history", "Which words were in each round, whether you got them, the verdict, and the text the speech model heard (never the audio)", "Spaced repetition: deciding what to show you next, your score and streak"],
  ["Your sessions", "When each sign-in started and expires (30 days), when it was last used, your browser's user-agent string and a salted hash of your IP address", "Keeping you signed in, and letting you sign out everywhere"],
  ["A security log", "Sign-ins, sign-outs, failed sign-ins and account deletions, with a salted hash of the IP address", "Spotting abuse. Kept for 90 days"],
];

export default function Privacy() {
  return (
    <div className="site">
      <SiteHeader lined />
      <main className="legal">
        <h1>Privacy policy</h1>
        <p className="updated">Last updated {LEGAL_UPDATED}</p>
        <p className="lead">
          Short version: we keep only what the app needs to schedule your words. Your voice is turned into text and
          thrown away, never stored. There are no ads, no analytics and no trackers, and nothing is sold. You can
          download or delete everything from the app at any time.
        </p>

        <h2>Who we are</h2>
        <p>
          Daily Dose of Chinese is a free, open-source project. &ldquo;We&rdquo; means the maintainers who run this copy of
          the app. The full source code is public on <a href={GITHUB_URL} target="_blank" rel="noreferrer">GitHub</a>, so
          you can check every claim on this page against the code.
        </p>

        <h2>Your voice</h2>
        <ul>
          <li>The microphone is only used while a card is on screen and the mic button is on. You can mute it at any time.</li>
          <li>When you finish speaking, that short clip (a few seconds at most) is sent to our speech server, turned into text by the Qwen3-ASR model, and discarded. It is held in memory only for the fraction of a second that takes.</li>
          <li>Audio is never written to disk, never kept in logs and never sent to a cloud speech service.</li>
          <li>The text the model heard (for example &ldquo;跪&rdquo;) is saved with your answer so you can see what it heard.</li>
        </ul>

        <h2>What we keep</h2>
        <div className="table-scroll">
          <table>
            <thead>
              <tr><th>What</th><th>Details</th><th>Why</th></tr>
            </thead>
            <tbody>
              {KEPT.map(([what, details, why]) => (
                <tr key={what}><td><b>{what}</b></td><td>{details}</td><td>{why}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          We don&apos;t keep raw IP addresses. Your IP is used in memory for a few minutes to rate-limit requests, and only
          a salted hash of it is stored.
        </p>

        <h2>Cookies and local storage</h2>
        <ul>
          <li><b>Sign-in cookie</b>: one cookie holding your session token, readable only by our server (httpOnly), valid for 30 days or until you sign out.</li>
          <li><b>Sign-in handshake cookie</b>: a second cookie that lives for at most 10 minutes while you sign in with Google, to check that the reply belongs to the request you started.</li>
          <li><b>Local storage</b>: your microphone sensitivity, kept in your browser only.</li>
        </ul>
        <p>No advertising, analytics or third-party cookies are used.</p>

        <h2>Who else is involved</h2>
        <ul>
          <li><b>Google</b> handles sign-in. We receive your account basics listed above, nothing else (no contacts, no Drive, no Gmail). See <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">Google&apos;s privacy policy</a>.</li>
          <li><b>Vercel</b> hosts the website and passes requests to our API. Like any host it sees requests in transit and keeps standard request logs. See <a href="https://vercel.com/legal/privacy-policy" target="_blank" rel="noreferrer">Vercel&apos;s privacy policy</a>.</li>
          <li><b>Cloudflare</b> carries traffic between the website and our API server, encrypted end to end with TLS. See <a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noreferrer">Cloudflare&apos;s privacy policy</a>.</li>
          <li>The API, the speech model and the database run on a computer operated by the maintainers. Nothing is shared with anyone else.</li>
        </ul>

        <h2>How long we keep it</h2>
        <ul>
          <li>Account, settings and learning history: until you delete your account.</li>
          <li>Sessions: they stop working after 30 days, and expired or signed-out sessions are erased after another 30 days.</li>
          <li>Security log: 90 days.</li>
        </ul>

        <h2>Your choices</h2>
        <ul>
          <li><b>See and download your data</b>: open the app, then Settings, then &ldquo;Download my data&rdquo; for a JSON file of everything we keep about you.</li>
          <li><b>Delete everything</b>: Settings, then &ldquo;Delete account&rdquo;. Your account, sessions, schedule and history are erased immediately and cannot be recovered.</li>
          <li><b>Sign out everywhere</b>: ends every session on every device at once.</li>
          <li>You can also remove the app&apos;s access in your <a href="https://myaccount.google.com/connections" target="_blank" rel="noreferrer">Google account settings</a>.</li>
        </ul>

        <h2>Security</h2>
        <p>
          Traffic is encrypted with TLS. Sessions are signed tokens that the API checks on every request, and that can be
          revoked instantly. The API only answers our own website, and limits how often anyone can call it.
          See <Link href="/terms">the terms</Link> for what we ask of you in return.
        </p>

        <h2>Children</h2>
        <p>The app is not meant for children under 13, and we don&apos;t knowingly keep their data.</p>

        <h2>Changes and questions</h2>
        <p>
          If this policy changes, the date at the top changes too, and the full history is in the project&apos;s Git log.
          Questions or requests: open an issue on{" "}
          <a href={`${GITHUB_URL}/issues`} target="_blank" rel="noreferrer">GitHub</a>.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
