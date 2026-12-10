import { test } from "node:test";
import assert from "node:assert/strict";
import { safeNext } from "../../src/lib/safe-next.ts";

test("keeps same-site paths", () => {
  assert.equal(safeNext("/app"), "/app");
  assert.equal(safeNext("/app/words?x=1#top"), "/app/words?x=1#top");
});

test("refuses anything that could leave the site", () => {
  for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "app", "/\u0000x", "/a\\b", "", null, undefined, "/" + "a".repeat(300)]) {
    assert.equal(safeNext(bad as string), "/app", String(bad));
  }
});
