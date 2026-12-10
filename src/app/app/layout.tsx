import type { Metadata } from "next";
import "./learn.css";

export const metadata: Metadata = { title: "Practise", robots: { index: false } };

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return children;
}
