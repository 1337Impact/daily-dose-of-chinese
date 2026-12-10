import Link from "next/link";
import Logo from "./Logo";
import { IGitHub } from "./Icons";
import { GITHUB_URL } from "@/lib/site";

export default function SiteHeader({ lined = false }: { lined?: boolean }) {
  return (
    <header className={`site-head${lined ? " lined" : ""}`}>
      <div className="wrap">
        <Logo />
        <nav className="nav" aria-label="Main">
          <Link className="link hide-sm" href="/#how">How it works</Link>
          <Link className="link hide-sm" href="/#faq">FAQ</Link>
          <a className="link hide-sm" href={GITHUB_URL} target="_blank" rel="noreferrer" aria-label="Source code on GitHub">
            <IGitHub />
          </a>
          <Link className="btn btn-primary btn-sm" href="/app">Open the app</Link>
        </nav>
      </div>
    </header>
  );
}
