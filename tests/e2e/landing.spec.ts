import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { shot } from "./helpers";

test("landing page explains the app and links to the legal pages", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Daily Dose of Chinese/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Ten Mandarin words a day.");
  // the demo card plays through a word, from "Say it" to a verdict
  await expect(page.getByText("Correct").or(page.getByText("Right sounds, check the tone")).first()).toBeVisible({ timeout: 12_000 });
  await shot(page, "landing");
  await page.emulateMedia({ colorScheme: "dark" });
  await shot(page, "landing-dark");
  await page.emulateMedia({ colorScheme: "light" });

  await page.getByRole("link", { name: "How it works" }).first().click();
  await expect(page.getByRole("heading", { name: "How it works" })).toBeInViewport();
  await shot(page, "landing-how");

  const faq = page.locator("details", { hasText: "What happens to my recordings?" });
  await faq.locator("summary").click();
  await expect(faq.getByText("never written to disk")).toBeVisible();

  await page.getByRole("link", { name: "Privacy" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Privacy policy" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Audio is never written to disk" })).toBeVisible();
  await shot(page, "privacy");
  await page.getByRole("link", { name: "Terms" }).last().click();
  await expect(page.getByRole("heading", { level: 1, name: "Terms of use" })).toBeVisible();
});

test("the landing page works on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Start today/ })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await shot(page, "landing-mobile");
});

test("the start button leads to sign-in, with a way back to the app", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /Start today/ }).click();
  await expect(page).toHaveURL(/\/signin\?next=%2Fapp/);
  await expect(page.getByRole("link", { name: "Continue with Google" })).toHaveAttribute("href", "/api/auth/google?next=%2Fapp");
  await shot(page, "signin");
});

test("unknown pages get a friendly 404", async ({ page }) => {
  const r = await page.goto("/nope");
  expect(r?.status()).toBe(404);
  await expect(page.getByText("This page doesn't exist")).toBeVisible();
});

test("the share card renders (and becomes docs/img/og.png)", async ({ page, request }) => {
  await page.goto("/");
  const og = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(og).toContain("/opengraph-image");
  const r = await request.get(new URL(og!).pathname);
  expect(r.status()).toBe(200);
  expect(r.headers()["content-type"]).toBe("image/png");
  const dir = path.join(__dirname, "../../docs/img");
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "og.png"), await r.body());
});
