import { test } from "node:test";
import assert from "node:assert/strict";
import { Endpointer, rms, type EndpointerEvent } from "../../src/lib/endpointer.ts";

const RATE = 16000;
const FRAME = 320; // 20 ms

function tone(amp: number): Float32Array {
  const f = new Float32Array(FRAME);
  for (let i = 0; i < FRAME; i++) f[i] = amp * Math.sin((2 * Math.PI * 220 * i) / RATE);
  return f;
}
const noise = (amp: number) => Float32Array.from({ length: FRAME }, () => (Math.random() * 2 - 1) * amp);

function feed(ep: Endpointer, frames: Float32Array[], listening = true): EndpointerEvent[] {
  return frames.map((f) => ep.push(f, listening)).filter((e): e is EndpointerEvent => e !== null);
}
const repeat = (n: number, make: () => Float32Array) => Array.from({ length: n }, make);

test("rms of a sine is amplitude / sqrt(2)", () => {
  assert.ok(Math.abs(rms(tone(0.5)) - 0.5 / Math.SQRT2) < 0.01);
});

test("hears a word: starts, then ends after the silence, with pre-roll", () => {
  const ep = new Endpointer();
  const events = feed(ep, [...repeat(50, () => noise(0.002)), ...repeat(25, () => tone(0.2)), ...repeat(40, () => noise(0.002))]);
  assert.deepEqual(events.map((e) => e.type), ["start", "end"]);
  const end = events[1] as Extract<EndpointerEvent, { type: "end" }>;
  // 15 frames of pre-roll + the whole word + the 650 ms of trailing silence
  assert.ok(end.frames.length >= 25 + 15, `got ${end.frames.length} frames`);
});

test("a click is dropped, not sent", () => {
  const ep = new Endpointer();
  const events = feed(ep, [...repeat(50, () => noise(0.002)), ...repeat(4, () => tone(0.3)), ...repeat(1, () => noise(0.002)), ...repeat(40, () => noise(0.002))]);
  assert.deepEqual(events.map((e) => e.type), ["start", "drop"]);
});

test("never starts while not listening, but keeps learning the noise floor", () => {
  const ep = new Endpointer();
  feed(ep, repeat(20, () => noise(0.002)));
  assert.deepEqual(feed(ep, repeat(400, () => tone(0.2)), false), []);
  assert.ok(ep.floor > 0.05, `the floor followed the loud room up (${ep.floor})`);
});

test("adapts to a noisy room: steady noise is not speech", () => {
  const ep = new Endpointer();
  const events = feed(ep, repeat(400, () => noise(0.03)));
  assert.equal(events.filter((e) => e.type === "start").length, 0);
});

test("a room that gets louder for good stops counting as speech after one capped utterance", () => {
  const ep = new Endpointer({ maxMs: 2000 });
  feed(ep, repeat(30, () => noise(0.002)));
  const events = feed(ep, repeat(500, () => noise(0.05)));
  assert.equal(events.filter((e) => e.type === "start").length, 1);
});

test("caps a long utterance at maxMs", () => {
  const ep = new Endpointer({ maxMs: 1000 });
  const events = feed(ep, [...repeat(20, () => noise(0.002)), ...repeat(80, () => tone(0.2))]);
  const end = events.find((e) => e.type === "end") as Extract<EndpointerEvent, { type: "end" }>;
  assert.ok(end, "ended at the cap");
  assert.equal(end.frames.length * 20, 1000);
});

test("stopping listening mid-word drops it", () => {
  const ep = new Endpointer();
  feed(ep, [...repeat(30, () => noise(0.002)), ...repeat(10, () => tone(0.2))]);
  assert.ok(ep.isSpeaking);
  assert.deepEqual(feed(ep, [tone(0.2)], false).map((e) => e.type), ["drop"]);
});
