import { test } from "node:test";
import assert from "node:assert/strict";
import { concat, resample } from "../../src/lib/resample.ts";

test("concat joins frames in order", () => {
  assert.deepEqual(Array.from(concat([Float32Array.of(1, 2), Float32Array.of(3)])), [1, 2, 3]);
});

test("48 kHz to 16 kHz keeps duration and averages", () => {
  const x = Float32Array.from({ length: 48000 }, (_, i) => (i % 3 === 0 ? 0.3 : 0));
  const y = resample(x, 48000, 16000);
  assert.equal(y.length, 16000);
  assert.ok(Math.abs(y[100] - 0.1) < 1e-6);
});

test("44.1 kHz works and same rate copies", () => {
  assert.equal(resample(new Float32Array(44100), 44100).length, 16000);
  const same = Float32Array.of(1, 2, 3);
  const out = resample(same, 16000);
  assert.deepEqual(Array.from(out), [1, 2, 3]);
  assert.notEqual(out, same);
});

test("upsampling is refused", () => {
  assert.throws(() => resample(new Float32Array(10), 8000));
});
