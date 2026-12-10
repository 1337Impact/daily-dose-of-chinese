import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { installFakeMic } from "./mic";
import { closeWindow, devSignIn, hanzi, listening, newWindow, shot } from "./helpers";

test("each learner has their own schedule", async ({ browser }, info) => {
  const a = await newWindow(browser, info);
  const b = await newWindow(browser, info);
  await installFakeMic(a);
  await installFakeMic(b);
  await devSignIn(a, "ann@example.com");
  await a.getByTestId("start").click();
  await listening(a, "贵");
  await a.keyboard.press("Space");
  await a.keyboard.press("1");
  await a.keyboard.press("Space");
  await expect(hanzi(a)).toHaveText("吗");

  await devSignIn(b, "bo@example.com");
  await expect(b.getByRole("heading", { name: "10 words for today" })).toBeVisible();
  await b.getByTestId("start").click();
  await expect(hanzi(b)).toHaveText("贵"); // Bo starts from the beginning
  await expect(b.getByTestId("score")).toHaveText("0/0");

  await a.reload();
  await expect(a.getByRole("heading", { name: /Welcome back\. 9 to go/ })).toBeVisible();
  await closeWindow(a, info);
  await closeWindow(b, info);
});

test("settings are saved to the account", async ({ page }) => {
  await devSignIn(page, "settings@example.com");
  await page.getByTestId("settings").click();
  await page.getByTestId("goal").selectOption("5");
  await page.getByTestId("strict").check();
  await page.keyboard.press("Escape");
  await page.reload();
  await page.getByTestId("settings").click();
  await expect(page.getByTestId("goal")).toHaveValue("5");
  await expect(page.getByTestId("strict")).toBeChecked();
});

test("download my data, then delete the account", async ({ page }) => {
  await installFakeMic(page);
  await devSignIn(page, "leaving@example.com");
  await page.getByTestId("start").click();
  await listening(page, "贵");
  await page.keyboard.press("Space");
  await page.keyboard.press("Space");
  await expect(hanzi(page)).toHaveText("吗");

  await page.getByTestId("settings").click();
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download my data" }).click();
  const file = await (await download).path();
  const data = JSON.parse(readFileSync(file, "utf8"));
  expect(data.user.email).toBe("leaving@example.com");
  expect(data.answers).toHaveLength(1);
  expect(data.answers[0]).toMatchObject({ word: "贵", ok: false, verdict: "revealed" });

  await expect(page.getByTestId("delete-account")).toBeDisabled();
  await page.getByTestId("confirm-delete").fill("delete");
  await shot(page, "app-delete");
  await page.getByTestId("delete-account").click();
  await expect(page).toHaveURL(/\/\?deleted=1$/);
  expect((await page.request.get("/api/v1/me")).status()).toBe(401);

  // signing in again starts a brand-new account
  await devSignIn(page, "leaving@example.com");
  await expect(page.getByRole("heading", { name: "10 words for today" })).toBeVisible();
});

test("sign out everywhere ends every session", async ({ browser }, info) => {
  const one = await newWindow(browser, info);
  const two = await newWindow(browser, info);
  await devSignIn(one, "twodevices@example.com");
  await devSignIn(two, "twodevices@example.com");
  await one.getByTestId("settings").click();
  await one.getByRole("button", { name: "Sign out everywhere" }).click();
  await expect(one).toHaveURL("http://localhost:3000/");
  await two.reload();
  await expect(two).toHaveURL(/\/signin\?expired=1/);
  await expect(two.getByText("Your session ended")).toBeVisible();
  await closeWindow(one, info);
  await closeWindow(two, info);
});
