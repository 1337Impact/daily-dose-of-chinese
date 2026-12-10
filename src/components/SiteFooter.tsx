import Link from "next/link";
import Logo from "./Logo";
import { IArrowOut } from "./Icons";
import { GITHUB_URL } from "@/lib/site";

export default function SiteFooter() {
  return (
    <footer className="site-foot">
      <div className="wrap">
        <div className="foot-grid">
          <div className="foot-brand">
            <Logo size={28} />
            <p>Ten Mandarin words a day, said out loud and checked by a speech model that runs on our own machine. Free and open source.</p>
          </div>
          <div>
            <h2>Learn</h2>
            <nav aria-label="Learn">
              <Link href="/app">Today&apos;s ten</Link>
              <Link href="/app/words">Your words</Link>
              <Link href="/#how">How it works</Link>
            </nav>
          </div>
          <div>
            <h2>Project</h2>
            <nav aria-label="Project">
              <a href={GITHUB_URL} target="_blank" rel="noreferrer">
                Source code <IArrowOut />
              </a>
              <Link href="/privacy">Privacy</Link>
              <Link href="/terms">Terms</Link>
            </nav>
          </div>
        </div>
        <div className="foot-base">
          <span>MIT licensed. Speech recognition by Qwen3-ASR, running locally with OpenVINO.</span>
          <span>No ads, no trackers.</span>
        </div>
      </div>
    </footer>
  );
}
