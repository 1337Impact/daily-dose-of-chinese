"use client";

import { useEffect, useRef, useState } from "react";
import { api, sendJson, type User } from "@/lib/client-api";

type Props = {
  open: boolean;
  onClose: () => void;
  user: User;
  onSaved: (u: User) => void;
  sensitivity: number;
  onSensitivity: (v: number) => void;
};

export default function SettingsDialog({ open, onClose, user, onSaved, sensitivity, onSensitivity }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  async function save(patch: Partial<User>) {
    setError("");
    const before = user;
    onSaved({ ...user, ...patch }); // show the change at once, roll back if the server refuses it
    try {
      const r = await api<{ user: User }>("me", sendJson("PATCH", patch));
      onSaved(r.user);
    } catch (e) {
      onSaved(before);
      setError(e instanceof Error ? e.message : "Could not save");
    }
  }

  async function deleteAccount() {
    setBusy(true);
    try {
      await api("me", { method: "DELETE" });
      const f = document.createElement("form");
      f.method = "post";
      f.action = "/api/auth/signout";
      const to = document.createElement("input");
      to.type = "hidden";
      to.name = "to";
      to.value = "deleted";
      f.appendChild(to);
      document.body.appendChild(f);
      f.submit();
    } catch (e) {
      setBusy(false);
      setError(e instanceof Error ? e.message : "Could not delete the account");
    }
  }

  return (
    <dialog ref={ref} className="settings" onClose={onClose} aria-labelledby="settings-title" data-testid="settings-dialog">
      <div className="settings-head">
        <h2 id="settings-title">Settings</h2>
        <button className="icon-btn" onClick={onClose} aria-label="Close settings">×</button>
      </div>

      <section>
        <h3>Practice</h3>
        <label className="field">
          <span>Cards per round</span>
          <select value={user.daily_goal} onChange={(e) => save({ daily_goal: Number(e.target.value) })} data-testid="goal">
            {[5, 10, 15, 20, 30].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <p className="field-note">Takes effect with your next round.</p>
        <label className="check">
          <input type="checkbox" checked={user.strict_tones} onChange={(e) => save({ strict_tones: e.target.checked })} data-testid="strict" />
          <span><b>Strict tones</b><br />A right syllable with the wrong tone counts as a miss.</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={user.auto_next} onChange={(e) => save({ auto_next: e.target.checked })} />
          <span><b>Move on automatically</b><br />Go to the next card a moment after a right answer.</span>
        </label>
        <label className="field">
          <span>Microphone sensitivity</span>
          <input type="range" min={1.5} max={6} step={0.5} value={7.5 - sensitivity} onChange={(e) => onSensitivity(7.5 - Number(e.target.value))} aria-describedby="sens-note" />
        </label>
        <p className="field-note" id="sens-note">Higher hears quieter voices. Lower ignores more background noise. Saved in this browser.</p>
      </section>

      <section>
        <h3>Your account</h3>
        <p className="field-note">Signed in as {user.email}. Days start at midnight in {user.timezone.replace(/_/g, " ")}.</p>
        <div className="row">
          <a className="btn btn-ghost btn-sm" href="/api/v1/me/export" download>Download my data</a>
          <form action="/api/auth/signout" method="post">
            <input type="hidden" name="all" value="1" />
            <button className="btn btn-ghost btn-sm" type="submit">Sign out everywhere</button>
          </form>
        </div>
      </section>

      <section className="danger">
        <h3>Delete account</h3>
        <p className="field-note">Erases your account, schedule and history right away. This can&apos;t be undone.</p>
        <label className="field">
          <span>Type <b>delete</b> to confirm</span>
          <input value={confirmDelete} onChange={(e) => setConfirmDelete(e.target.value)} autoComplete="off" data-testid="confirm-delete" />
        </label>
        <button className="btn btn-danger btn-sm" disabled={confirmDelete !== "delete" || busy} onClick={deleteAccount} data-testid="delete-account">
          Delete my account
        </button>
      </section>
      {error && <p className="notice" role="alert">{error}</p>}
    </dialog>
  );
}
