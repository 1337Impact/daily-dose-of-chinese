import { test } from "node:test";
import assert from "node:assert/strict";
import { markPinyin, markSyllable } from "../../src/lib/pinyin.ts";

test("puts the tone mark on the right vowel", () => {
  assert.equal(markSyllable("gui4"), "guì"); // last vowel of "ui"
  assert.equal(markSyllable("hao3"), "hǎo"); // a wins
  assert.equal(markSyllable("xie4"), "xiè"); // e wins
  assert.equal(markSyllable("dou1"), "dōu"); // o of "ou"
  assert.equal(markSyllable("liu2"), "liú"); // last vowel of "iu"
  assert.equal(markSyllable("nv3"), "nǚ");
  assert.equal(markSyllable("lv4"), "lǜ");
});

test("neutral tone and unknown input", () => {
  assert.equal(markSyllable("ma5"), "ma");
  assert.equal(markSyllable("ma"), "ma");
  assert.equal(markSyllable("n2"), "n"); // 嗯: no vowel to mark
  assert.equal(markSyllable("hello!"), "hello!");
});

test("marks a whole phrase", () => {
  assert.equal(markPinyin("mei2 guan1 xi5"), "méi guān xi");
  assert.equal(markPinyin("  zhi1   dao4 "), "zhī dào");
  assert.equal(markPinyin(""), "");
});
