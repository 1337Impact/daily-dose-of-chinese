import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";

export default function NotFound() {
  return (
    <div className="site">
      <SiteHeader />
      <main className="page-narrow" style={{ textAlign: "center", paddingTop: 48 }}>
        <div className="hz" style={{ fontSize: 96, fontWeight: 700, color: "var(--seal)", lineHeight: 1.1 }}>迷路</div>
        <p style={{ color: "var(--muted)", margin: "4px 0 0" }}>mí lù · lost your way</p>
        <h1 style={{ marginBottom: 8 }}>This page doesn&apos;t exist</h1>
        <p><Link className="btn btn-primary" href="/">Back to the start</Link></p>
      </main>
    </div>
  );
}
