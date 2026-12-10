import Link from "next/link";
import { SITE_NAME } from "@/lib/site";

/** The seal: 说 (shuō, "to speak") in a vermilion chop, next to the name. */
export function Seal({ size = 32 }: { size?: number }) {
  return (
    <span className="seal" style={{ width: size, height: size, fontSize: size * 0.6 }} aria-hidden>
      说
    </span>
  );
}

export default function Logo({ href = "/", size = 32 }: { href?: string; size?: number }) {
  return (
    <Link href={href} className="brand" aria-label={`${SITE_NAME} home`}>
      <Seal size={size} />
      <span className="brand-name">{SITE_NAME}</span>
    </Link>
  );
}
