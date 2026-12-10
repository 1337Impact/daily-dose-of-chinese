import type { Metadata, Viewport } from "next";
import { Noto_Sans, Noto_Serif_SC } from "next/font/google";
import "./globals.css";
import { SITE_NAME, SITE_URL } from "@/lib/site";

const sans = Noto_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-noto",
  display: "swap",
});

// Chinese fonts are big: next/font serves them in unicode-range slices, so a page only downloads the
// characters it shows. No preload, since the slices are only known at render time.
const serifSc = Noto_Serif_SC({
  weight: ["500", "700"],
  variable: "--font-serif-sc",
  display: "swap",
  preload: false,
});

const title = `${SITE_NAME}: ten Mandarin words a day, out loud`;
const description =
  "See a word in hanzi, say it out loud, and hear back whether your syllables and tones were right. Ten words a day, spaced repetition, free and open source.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: title, template: `%s | ${SITE_NAME}` },
  description,
  applicationName: SITE_NAME,
  openGraph: { type: "website", siteName: SITE_NAME, title, description, url: "/" },
  twitter: { card: "summary_large_image", title, description },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f4ee" },
    { media: "(prefers-color-scheme: dark)", color: "#151412" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${sans.variable} ${serifSc.variable}`}>
      <body>{children}</body>
    </html>
  );
}
