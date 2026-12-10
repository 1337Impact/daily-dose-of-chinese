// Joins the videos of the last end-to-end run into one file, each clip captioned with its test's name.
//   npm run test:e2e:record      (or: node --experimental-strip-types scripts/make-video.ts [out.mp4])
// Reads test-results/results.json (Playwright's JSON reporter) and needs ffmpeg with libx264 and drawtext.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

type Attachment = { name: string; path?: string };
type Result = { status: string; attachments: Attachment[] };
type Spec = { title: string; file: string; tests: { results: Result[] }[] };
type Suite = { title: string; specs?: Spec[]; suites?: Suite[] };

const ROOT = path.join(import.meta.dirname, "..");
const OUT = path.resolve(process.argv[2] ?? path.join(ROOT, "docs/video/e2e-tests.mp4"));
const ORDER = ["landing", "learn", "account", "security"]; // the story: the site, a round, the account, the locks
const W = 1280;
const H = 800;

const report = JSON.parse(readFileSync(path.join(ROOT, "test-results/results.json"), "utf8")) as { suites: Suite[] };
const specs: Spec[] = [];
const walk = (s: Suite) => {
  specs.push(...(s.specs ?? []));
  (s.suites ?? []).forEach(walk);
};
report.suites.forEach(walk);
const rank = (f: string) => ORDER.findIndex((o) => path.basename(f).startsWith(o));
specs.sort((a, b) => rank(a.file) - rank(b.file));

const font = execFileSync("fc-match", ["-f", "%{file}", "DejaVu Sans:bold"]).toString().trim();
const tmp = mkdtempSync(path.join(tmpdir(), "dd-video-"));
const parts: string[] = [];

for (const spec of specs) {
  const result = spec.tests[0]?.results.at(-1);
  if (!result) continue;
  const videos = result.attachments.filter((a) => a.name === "video" && a.path && existsSync(a.path));
  videos.forEach((v, i) => {
    const caption = path.join(tmp, `c${parts.length}.txt`);
    const mark = result.status === "passed" ? "PASS" : result.status.toUpperCase();
    const label = `${mark}  ${path.basename(spec.file, ".spec.ts")} › ${spec.title}${videos.length > 1 ? `  (window ${i + 1})` : ""}`;
    writeFileSync(caption, label);
    const out = path.join(tmp, `p${parts.length}.mp4`);
    const vf = [
      `scale=${W}:${H}:force_original_aspect_ratio=decrease`,
      `pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=0x1c1b19`,
      "fps=25",
      `drawtext=fontfile=${font}:textfile=${caption}:x=24:y=h-52:fontsize=22:fontcolor=white:box=1:boxcolor=0x1c1b19@0.82:boxborderw=12`,
    ].join(",");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", v.path!, "-vf", vf, "-an", "-c:v", "libx264", "-preset", "veryfast",
      "-crf", "28", "-pix_fmt", "yuv420p", out]);
    parts.push(out);
  });
}

if (!parts.length) throw new Error("no videos found: run the end-to-end tests first");
const list = path.join(tmp, "list.txt");
writeFileSync(list, parts.map((p) => `file '${p}'`).join("\n"));
mkdirSync(path.dirname(OUT), { recursive: true });
execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", "-movflags", "+faststart", OUT]);
rmSync(tmp, { recursive: true, force: true });
console.log(`${parts.length} clips -> ${path.relative(process.cwd(), OUT)}`);
