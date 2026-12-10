import { test } from "node:test";
import assert from "node:assert/strict";
import { base64url, challenge, randomToken } from "../../src/lib/pkce.ts";

test("RFC 7636 appendix B example", async () => {
  assert.equal(await challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
});

test("random tokens are url-safe and unique", () => {
  const a = randomToken();
  const b = randomToken(48);
  assert.match(a, /^[A-Za-z0-9_-]{43}$/);
  assert.match(b, /^[A-Za-z0-9_-]{64}$/);
  assert.notEqual(a, randomToken());
  assert.equal(base64url(new Uint8Array([251, 255])), "-_8");
});
