"use client";

import { useSearchParams } from "next/navigation";
import { IGoogle } from "../Icons";

export default function GoogleButton() {
  const next = useSearchParams().get("next") ?? "/app";
  return (
    <a className="btn google-btn" href={`/api/auth/google?next=${encodeURIComponent(next)}`}>
      <IGoogle size={20} /> Continue with Google
    </a>
  );
}
