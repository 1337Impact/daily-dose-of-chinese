// Joins microphone frames and converts them to 16 kHz mono, the rate the speech model expects.

export function concat(frames: Float32Array[]): Float32Array {
  const n = frames.reduce((a, f) => a + f.length, 0);
  const out = new Float32Array(n);
  let o = 0;
  for (const f of frames) {
    out.set(f, o);
    o += f.length;
  }
  return out;
}

/** Box-filter downsampling: each output sample averages its span of input (cheap anti-aliasing). */
export function resample(input: Float32Array, from: number, to = 16000): Float32Array {
  if (from === to) return input.slice();
  if (from < to) throw new Error("upsampling is not supported");
  const ratio = from / to;
  const len = Math.floor(input.length / ratio);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const a = Math.floor(i * ratio);
    const b = Math.min(input.length, Math.floor((i + 1) * ratio));
    let s = 0;
    for (let k = a; k < b; k++) s += input[k];
    out[i] = s / Math.max(1, b - a);
  }
  return out;
}
