import type { Metadata } from "next";
import WordsApp from "@/components/words/WordsApp";

export const metadata: Metadata = { title: "Your words" };

export default function WordsPage() {
  return <WordsApp />;
}
