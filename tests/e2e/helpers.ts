import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, type Browser, type Page, type TestInfo } from "@playwright/test";

const SHOTS = path.join(__dirname, "../../docs/screenshots");
mkdirSync(SHOTS, { recursive: true });

/** Saves a screenshot for the README and docs (docs/screenshots/<name>.png). */
export async function shot(page: Page, name: string, fullPage = false) {
  await page.waitForTimeout(250); // let transitions settle
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage });
}

/** A second browser window (its own cookies), recorded on video like the test's own page. */
export async function newWindow(browser: Browser, info: TestInfo): Promise<Page> {
  const size = { width: 1280, height: 800 };
  const ctx = await browser.newContext({ viewport: size, recordVideo: { dir: info.outputDir, size } });
  return ctx.newPage();
}

/** Closes a window from newWindow() and attaches its video to the test, like Playwright does for `page`. */
export async function closeWindow(page: Page, info: TestInfo) {
  const video = page.video();
  await page.context().close();
  if (video) await info.attach("video", { path: await video.path(), contentType: "video/webm" });
}

/** Signs in through "Continue as a test learner" (dev sign-in, on only in tests). */
export async function devSignIn(page: Page, email = "learner@example.com") {
  await page.goto("/signin");
  await page.locator('form[action="/api/auth/dev"] input[name="email"]').evaluate((el, v) => ((el as HTMLInputElement).value = v), email);
  await page.getByTestId("dev-login").click();
  await expect(page).toHaveURL(/\/app$/);
}

export const hanzi = (page: Page) => page.getByTestId("hanzi");
export const status = (page: Page) => page.getByTestId("status");

/** Waits until the card is up and the app is listening for an answer. */
export async function listening(page: Page, word?: string) {
  if (word) await expect(hanzi(page)).toHaveText(word, { timeout: 8000 });
  await expect(status(page)).toHaveText(/^Say it/);
  await page.waitForTimeout(150);
}
