import { readFileSync } from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";

// A fake microphone. getUserMedia returns a stream fed by an AudioContext we control, and say() plays a
// recorded clip into it, so the page hears it through its real worklet, endpointer and resampler.

const FIXTURES = path.join(__dirname, "../../backend/tests/fixtures");
const CASES: { clip: string; said: string }[] = JSON.parse(readFileSync(path.join(FIXTURES, "listening.json"), "utf8")).cases;

export async function installFakeMic(page: Page) {
  await page.addInitScript(() => {
    const ctx = new AudioContext({ sampleRate: 48000 });
    const dest = ctx.createMediaStreamDestination();
    // a whisper of noise, like a real room, so the endpointer has a floor to calibrate on
    const noise = ctx.createBufferSource();
    const nb = ctx.createBuffer(1, 48000, 48000);
    const ch = nb.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * 0.002;
    noise.buffer = nb;
    noise.loop = true;
    noise.connect(dest);
    noise.start();
    const w = window as unknown as { __say: (b64: string) => Promise<void>; __micRequests: number };
    w.__micRequests = 0;
    w.__say = async (b64: string) => {
      await ctx.resume();
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const buf = await ctx.decodeAudioData(bytes.buffer);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(dest);
      await new Promise<void>((done) => {
        src.onended = () => done();
        src.start();
      });
    };
    navigator.mediaDevices.getUserMedia = async () => {
      w.__micRequests++;
      await ctx.resume();
      return dest.stream;
    };
  });
}

/** Plays the recorded clip of `word` (hanzi) into the fake microphone. */
export async function say(page: Page, word: string) {
  const c = CASES.find((x) => x.said === word);
  if (!c) throw new Error(`no clip for ${word}`);
  const b64 = readFileSync(path.join(FIXTURES, "audio", c.clip)).toString("base64");
  await page.evaluate((b) => (window as unknown as { __say: (x: string) => Promise<void> }).__say(b), b64);
}
