// Decides when someone has started and finished speaking, from short frames of microphone audio.
// Energy-based and adaptive: it keeps a running estimate of the background noise and treats sound well
// above it as speech. Pure logic (no Web Audio), so it can be tested with synthetic frames.

export type EndpointerOptions = {
  frameMs: number;        // length of each frame fed in
  sensitivity: number;    // speech threshold as a multiple of the noise floor (lower = more sensitive)
  minThreshold: number;   // absolute RMS floor for the threshold
  startFrames: number;    // consecutive loud frames that start an utterance
  endSilenceMs: number;   // quiet time that ends it
  maxMs: number;          // hard cap on an utterance
  minSpeechMs: number;    // shorter bursts (a click, a cough) are dropped
  preRollFrames: number;  // audio kept from just before the start, so the first consonant isn't clipped
  warmupFrames: number;   // the first frames only calibrate the noise floor (a noisy room is not a word)
};

export const DEFAULTS: EndpointerOptions = {
  frameMs: 20, sensitivity: 3, minThreshold: 0.006, startFrames: 3, endSilenceMs: 650, maxMs: 6000,
  minSpeechMs: 120, preRollFrames: 15, warmupFrames: 15,
};

export type EndpointerEvent =
  | { type: "start" }
  | { type: "end"; frames: Float32Array[] }
  | { type: "drop" };

export function rms(frame: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i];
  return Math.sqrt(sum / Math.max(1, frame.length));
}

export class Endpointer {
  opts: EndpointerOptions;
  floor = 0.004;
  level = 0; // last frame's loudness relative to the threshold, 0..1, for a meter
  private speaking = false;
  private loudRun = 0;
  private silenceMs = 0;
  private speechMs = 0;
  private pre: Float32Array[] = [];
  private buf: Float32Array[] = [];
  private energies: number[] = [];
  private seen = 0;

  constructor(opts: Partial<EndpointerOptions> = {}) {
    this.opts = { ...DEFAULTS, ...opts };
  }

  get threshold(): number {
    return Math.max(this.opts.minThreshold, this.floor * this.opts.sensitivity);
  }

  get isSpeaking(): boolean {
    return this.speaking;
  }

  /** Forget a half-heard utterance (the card changed, the mic was muted). */
  reset(): void {
    this.speaking = false;
    this.loudRun = 0;
    this.buf = [];
  }

  /** Feed one frame. `listening` false still tracks the noise floor but never starts an utterance. */
  push(frame: Float32Array, listening = true): EndpointerEvent | null {
    const o = this.opts;
    const e = rms(frame);
    const thr = this.threshold;
    this.level = Math.min(1, e / (thr * 3));
    this.seen++;
    if (this.seen <= o.warmupFrames) {
      // calibrating: follow the room quickly in both directions, never start
      this.floor = this.seen === 1 ? Math.max(e, 0.0005) : this.floor * 0.7 + e * 0.3;
      this.pre.push(frame);
      if (this.pre.length > o.preRollFrames) this.pre.shift();
      return null;
    }
    if (!this.speaking) {
      // follow the background noise down quickly and up slowly
      this.floor = e < this.floor ? this.floor * 0.9 + e * 0.1 : this.floor * 0.995 + e * 0.005;
      this.floor = Math.max(this.floor, 0.0005);
      this.pre.push(frame);
      if (this.pre.length > o.preRollFrames) this.pre.shift();
      if (!listening) {
        this.loudRun = 0;
        return null;
      }
      this.loudRun = e > thr ? this.loudRun + 1 : 0;
      if (this.loudRun >= o.startFrames) {
        this.speaking = true;
        this.buf = this.pre.slice();
        this.pre = [];
        this.silenceMs = 0;
        this.speechMs = o.startFrames * o.frameMs;
        this.energies = [];
        return { type: "start" };
      }
      return null;
    }
    this.buf.push(frame);
    this.energies.push(e);
    if (e > thr * 0.7) {
      this.silenceMs = 0;
      this.speechMs += o.frameMs;
    } else {
      this.silenceMs += o.frameMs;
    }
    const total = this.buf.length * o.frameMs;
    if (this.silenceMs >= o.endSilenceMs || total >= o.maxMs || !listening) {
      const frames = this.buf;
      if (total >= o.maxMs) {
        // nobody says one word for that long without a pause: most likely the room got louder, so treat
        // its typical level as the new floor
        const sorted = this.energies.slice().sort((a, b) => a - b);
        this.floor = Math.max(this.floor, 0.8 * sorted[Math.floor(sorted.length / 2)]);
      }
      this.reset();
      if (!listening || this.speechMs < o.minSpeechMs) return { type: "drop" };
      return { type: "end", frames };
    }
    return null;
  }
}
