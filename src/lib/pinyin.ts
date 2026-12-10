// Tone-numbered pinyin ("gui4 ma5") to tone marks ("guì ma"), for showing what the speech model heard.

const MARKS: Record<string, string> = { a: "āáǎà", e: "ēéěè", i: "īíǐì", o: "ōóǒò", u: "ūúǔù", v: "ǖǘǚǜ" };

/** Which vowel carries the mark: a or e first, then the o of "ou", otherwise the last vowel. */
function markIndex(plain: string): number {
  const ae = plain.search(/[ae]/);
  if (ae >= 0) return ae;
  const ou = plain.indexOf("ou");
  if (ou >= 0) return ou;
  for (let i = plain.length - 1; i >= 0; i--) if ("iouv".includes(plain[i])) return i;
  return -1;
}

export function markSyllable(syllable: string): string {
  const m = /^([a-zü]+?)([1-5])?$/.exec(syllable.toLowerCase());
  if (!m) return syllable;
  const plain = m[1].replace(/ü/g, "v");
  const tone = m[2] ? Number(m[2]) : 5;
  const shown = (s: string) => s.replace(/v/g, "ü");
  if (tone === 5) return shown(plain);
  const i = markIndex(plain);
  if (i < 0) return shown(plain);
  return shown(plain.slice(0, i)) + MARKS[plain[i]][tone - 1] + shown(plain.slice(i + 1));
}

export function markPinyin(numbered: string): string {
  return numbered.split(/\s+/).filter(Boolean).map(markSyllable).join(" ");
}
