"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Me } from "@/lib/client-api";
import Logo from "../Logo";
import { IBook, IFlame, IGear } from "../Icons";

export default function AppHeader({ me, onSettings, active = "learn" }: { me: Me | null; onSettings?: () => void; active?: "learn" | "words" }) {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!menu.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const u = me?.user;
  const initial = (u?.name || u?.email || "?").slice(0, 1).toUpperCase();
  return (
    <header className="site-head lined">
      <div className="wrap app-head">
        <Logo href="/app" />
        <nav className="app-nav" aria-label="App">
          {me && (
            <>
              <span className="stat" title="Days in a row" data-testid="streak"><IFlame /> {me.stats.streak}</span>
              <span className="stat hide-xs" title="Words you have met, out of the whole deck">{me.stats.learned}/{me.stats.deck}</span>
            </>
          )}
          {active === "learn" ? (
            <Link className="icon-btn" href="/app/words" title="Your words" aria-label="Your words"><IBook /></Link>
          ) : (
            <Link className="btn btn-ghost btn-sm" href="/app">Practise</Link>
          )}
          {onSettings && (
            <button className="icon-btn" onClick={onSettings} title="Settings" aria-label="Settings" data-testid="settings"><IGear /></button>
          )}
          <div className="account" ref={menu}>
            <button className="avatar" onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open} aria-label="Account" data-testid="account">
              {u?.picture ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={u.picture} alt="" referrerPolicy="no-referrer" width={34} height={34} />
              ) : (
                <span>{initial}</span>
              )}
            </button>
            {open && u && (
              <div className="menu" role="menu">
                <div className="menu-who">
                  <b>{u.name || "Learner"}</b>
                  <span>{u.email}</span>
                </div>
                <Link role="menuitem" href="/app/words">Your words</Link>
                {onSettings && <button role="menuitem" onClick={() => { setOpen(false); onSettings(); }}>Settings</button>}
                <form action="/api/auth/signout" method="post">
                  <button role="menuitem" type="submit" data-testid="signout">Sign out</button>
                </form>
              </div>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}
