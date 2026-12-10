import { ImageResponse } from "next/og";

// The share card: the seal, the promise, and one card answered. Rendered once at build time. The fonts are
// fetched from Google Fonts as tiny subsets (only the characters drawn here), the same source next/font uses.

export const alt = "Daily Dose of Chinese: ten Mandarin words a day, said out loud";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const INK = "#1d1b18";
const PAPER = "#f7f4ee";
const SEAL = "#c8402c";
const JADE = "#1f7a55";

const HEAD = ["Ten Mandarin words a day.", "Said out loud."];
const SMALL = "Daily Dose of Chinese · Checks your syllables and tones · free and open source TODAY 1/1 Correct expensive guì";

async function font(family: string, weight: number, text: string): Promise<ArrayBuffer> {
  "use cache";
  const url = `https://fonts.googleapis.com/css2?family=${family.replace(/ /g, "+")}:wght@${weight}&text=${encodeURIComponent(text)}`;
  const css = await (await fetch(url)).text();
  const src = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/)?.[1];
  if (!src) throw new Error(`no font file for ${family} ${weight}`);
  return (await fetch(src)).arrayBuffer();
}

export default async function OpengraphImage() {
  const [sans, bold, serif] = await Promise.all([
    font("Noto Sans", 500, SMALL),
    font("Noto Sans", 800, HEAD.join(" ")),
    font("Noto Serif SC", 700, "说贵"),
  ]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: PAPER, padding: 72, fontFamily: "Noto Sans" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <div style={{ width: 64, height: 64, borderRadius: 16, background: SEAL, color: PAPER, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Noto Serif SC", fontSize: 44 }}>说</div>
            <div style={{ fontSize: 32, color: INK }}>Daily Dose of Chinese</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", fontWeight: 800, fontSize: 70, lineHeight: 1.06, letterSpacing: -2 }}>
            <div style={{ color: INK }}>{HEAD[0]}</div>
            <div style={{ color: SEAL }}>{HEAD[1]}</div>
          </div>
          <div style={{ fontSize: 25, color: "#5a554c" }}>Checks your syllables and tones · free and open source</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", marginLeft: 40 }}>
          <div style={{ display: "flex", flexDirection: "column", width: 290, padding: 30, borderRadius: 28, background: "#fffdf9", border: `3px solid ${JADE}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 20, color: "#8a8478" }}>
              <span>TODAY</span>
              <span style={{ color: INK }}>1/1</span>
            </div>
            <div style={{ fontFamily: "Noto Serif SC", fontSize: 132, color: INK, lineHeight: 1.2, marginTop: 8 }}>贵</div>
            <div style={{ fontSize: 40, color: INK, marginTop: 6 }}>guì</div>
            <div style={{ fontSize: 22, color: "#8a8478" }}>expensive</div>
            <div style={{ fontSize: 24, color: JADE, marginTop: 22 }}>Correct</div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Noto Sans", data: sans, weight: 500, style: "normal" },
        { name: "Noto Sans", data: bold, weight: 800, style: "normal" },
        { name: "Noto Serif SC", data: serif, weight: 700, style: "normal" },
      ],
    },
  );
}
