import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { GITHUB_URL, LEGAL_UPDATED } from "@/lib/site";
import "../legal.css";

export const metadata: Metadata = {
  title: "Terms of use",
  description: "The terms for using Daily Dose of Chinese: a free, open-source practice app that comes as it is.",
  alternates: { canonical: "/terms" },
};

export default function Terms() {
  return (
    <div className="site">
      <SiteHeader lined />
      <main className="legal">
        <h1>Terms of use</h1>
        <p className="updated">Last updated {LEGAL_UPDATED}</p>
        <p className="lead">
          Short version: the app is free and comes as it is. Use it to practise Mandarin, be fair to the server, and
          don&apos;t try to break it. We may change or stop it, and you can delete your account whenever you like.
        </p>

        <h2>1. Using the app</h2>
        <p>
          By signing in you agree to these terms and to the <Link href="/privacy">privacy policy</Link>. You need a Google
          account, and you must be at least 13 years old. You are responsible for what happens under your account, so
          sign out on shared devices.
        </p>

        <h2>2. Fair use</h2>
        <ul>
          <li>Use the app for your own language practice.</li>
          <li>Don&apos;t automate it, scrape it, or send audio that isn&apos;t your own speech practice.</li>
          <li>Don&apos;t try to get around the rate limits, reach other people&apos;s data, or attack the service. Found a security issue? Please report it privately through GitHub instead.</li>
        </ul>
        <p>We may suspend accounts that break these rules or put the service at risk.</p>

        <h2>3. What the app can and can&apos;t promise</h2>
        <ul>
          <li>The speech checker is a machine learning model. It is usually right, and sometimes wrong, especially on single syllables. Treat its verdicts as practice feedback, not as an exam result. You can always override them.</li>
          <li>The app runs on a computer operated by volunteers. It may be slow or offline at times, and features may change or end. We&apos;ll try to give notice before shutting it down, so you can download your data.</li>
        </ul>

        <h2>4. Your data and our code</h2>
        <p>
          Your learning history is yours: you can download it or delete it at any time, as the privacy policy explains.
          The app&apos;s code and word list are open source under the{" "}
          <a href={`${GITHUB_URL}/blob/main/LICENSE`} target="_blank" rel="noreferrer">MIT license</a>.
        </p>

        <h2>5. No warranty</h2>
        <p>
          The service is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;, without warranties of any kind,
          express or implied, including fitness for a particular purpose. To the extent the law allows, the maintainers
          are not liable for any indirect or consequential loss arising from your use of the app. Nothing in these terms
          limits rights you have under consumer law that can&apos;t be limited.
        </p>

        <h2>6. Ending</h2>
        <p>
          You can stop using the app and delete your account at any time from the settings. We may end access for
          accounts that break these terms.
        </p>

        <h2>7. Changes and contact</h2>
        <p>
          If these terms change, the date at the top changes and the history is in the project&apos;s Git log. Continuing
          to use the app after a change means you accept the new terms. Questions: open an issue on{" "}
          <a href={`${GITHUB_URL}/issues`} target="_blank" rel="noreferrer">GitHub</a>.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
