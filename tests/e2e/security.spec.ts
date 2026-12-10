import { expect, test } from "@playwright/test";
import { devSignIn } from "./helpers";

test("pages carry strict security headers", async ({ request }) => {
  const r = await request.get("/");
  const h = r.headers();
  expect(h["content-security-policy"]).toContain("default-src 'self'");
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["permissions-policy"]).toContain("microphone=(self)");
  expect(h["x-powered-by"]).toBeUndefined();
});

test("the app and the API need a session", async ({ page, request }) => {
  await page.goto("/app/words");
  await expect(page).toHaveURL(/\/signin\?next=%2Fapp%2Fwords/);
  const r = await request.get("/api/v1/me");
  expect(r.status()).toBe(401);
});

test("only listed API routes pass through", async ({ page }) => {
  await devSignIn(page);
  const codes = await page.evaluate(async () => {
    const get = (p: string, init?: RequestInit) => fetch(p, init).then((r) => r.status);
    return {
      me: await get("/api/v1/me"),
      status: await get("/api/v1/status"),
      docs: await get("/api/v1/../../docs"),
      unknown: await get("/api/v1/auth/dev", { method: "POST" }),
    };
  });
  expect(codes).toEqual({ me: 200, status: 404, docs: 404, unknown: 404 });
});

test("cross-site requests are refused", async ({ page, request }) => {
  await devSignIn(page);
  const cookies = await page.context().cookies();
  const cookie = cookies.map((c) => `${c.name}=${c.value}`).join("; ");
  const evil = { Cookie: cookie, Origin: "https://evil.example" };
  expect((await request.post("/api/v1/round", { headers: evil })).status()).toBe(403);
  expect((await request.delete("/api/v1/me", { headers: evil })).status()).toBe(403);
  expect((await request.post("/api/auth/signout", { headers: evil })).status()).toBe(403);
  // the same call from our own origin works
  expect((await request.get("/api/v1/me", { headers: { Cookie: cookie } })).status()).toBe(200);
});

test("the API refuses callers without the proxy key", async ({ request }) => {
  const r = await request.get("http://127.0.0.1:8196/v1/me");
  expect(r.status()).toBe(403);
  expect((await r.json()).code).toBe("forbidden");
});

test("a forged or tampered session cookie is rejected and cleared", async ({ page, context }) => {
  await devSignIn(page);
  const [c] = (await context.cookies()).filter((x) => x.name.endsWith("dd_session"));
  await context.addCookies([{ ...c, value: c.value.slice(0, -4) + "AAAA" }]);
  const r = await page.request.get("/api/v1/me");
  expect(r.status()).toBe(401);
  expect(r.headers()["set-cookie"]).toContain("dd_session=;");
  // the open app notices on its next call and sends you to sign in; so does a fresh visit
  await page.goto("/app/words").catch(() => {});
  await expect(page).toHaveURL(/\/signin/);
});

test("signing out ends the session on the server, not just in the browser", async ({ page, context }) => {
  await devSignIn(page);
  const saved = (await context.cookies()).filter((x) => x.name.endsWith("dd_session"));
  await page.getByTestId("account").click();
  await page.getByTestId("signout").click();
  await expect(page).toHaveURL("http://localhost:3000/");
  // replaying the old cookie no longer works
  await context.addCookies(saved);
  expect((await page.request.get("/api/v1/me")).status()).toBe(401);
});

test("the session cookie is httpOnly, SameSite=Lax and lasts 30 days", async ({ page, context }) => {
  await devSignIn(page);
  const [c] = (await context.cookies()).filter((x) => x.name.endsWith("dd_session"));
  expect(c.httpOnly).toBe(true);
  expect(c.sameSite).toBe("Lax");
  const days = (c.expires * 1000 - Date.now()) / 86_400_000;
  expect(days).toBeGreaterThan(29.9);
  expect(days).toBeLessThanOrEqual(30);
  expect(await page.evaluate(() => document.cookie)).not.toContain("dd_session");
});
