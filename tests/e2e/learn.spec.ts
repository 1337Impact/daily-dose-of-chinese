import { expect, test } from "@playwright/test";
import { installFakeMic, say } from "./mic";
import { devSignIn, hanzi, listening, shot, status } from "./helpers";

// One whole day's round, answered by voice through the fake microphone, covering every verdict:
// correct, tone (lenient and strict), wrong, revealed, overrides, mute, auto-advance, then the summary.
test("a full round of ten, by voice", async ({ page }) => {
  test.setTimeout(240_000);
  await installFakeMic(page);
  await devSignIn(page);
  await expect(page.getByRole("heading", { name: "10 words for today" })).toBeVisible();
  await shot(page, "app-ready");
  await page.getByTestId("start").click();
  await expect(hanzi(page)).toHaveText("贵");
  await expect(page.getByTestId("card")).toContainText("New card");
  await page.waitForTimeout(600); // the endpointer calibrates on the room for 300 ms
  await listening(page);
  await shot(page, "app-card");

  // 贵: this synthetic clip sits on the guì/guī boundary, so either "correct" or "check the tone" is fine;
  // both count while strict tones is off
  await say(page, "贵");
  await expect(status(page)).toHaveText(/^(Correct!|Right sounds\. Check the tone\.)$/);
  await expect(page.getByTestId("heard")).toContainText(/gu[īì]/);
  await expect(page.getByTestId("pinyin")).toHaveText("guì");
  await expect(page.getByTestId("score")).toHaveText("1/1");
  // auto-advance
  await listening(page, "吗");

  // 吗: correct, green
  await say(page, "吗");
  await expect(status(page)).toHaveText("Correct!");
  await expect(page.getByTestId("card")).toHaveClass(/ok/);
  await shot(page, "app-correct");
  await expect(hanzi(page)).toHaveText("也", { timeout: 8000 });

  // 也: say the wrong word, then give up and reveal, then override as right
  await say(page, "没关系");
  await expect(status(page)).toContainText("Not quite");
  await expect(page.getByTestId("heard")).toContainText("没关系");
  await shot(page, "app-wrong");
  await page.keyboard.press("Space");
  await expect(page.getByTestId("card")).toHaveClass(/miss/);
  await expect(page.getByTestId("pinyin")).toBeVisible();
  await page.keyboard.press("1");
  await expect(status(page)).toHaveText("Marked as right");
  await expect(page.getByTestId("mark-right")).toHaveClass(/selected/);
  await page.keyboard.press("Space");

  // 多: reveal with the button, no answer: a miss
  await expect(hanzi(page)).toHaveText("多");
  await page.getByTestId("reveal").click();
  await expect(page.getByTestId("card")).toHaveClass(/miss/);
  await page.getByTestId("next").click();

  // 能: correct
  await listening(page, "能");
  await say(page, "能");
  await expect(status(page)).toHaveText("Correct!");
  await listening(page, "想");

  // 想: turn on strict tones; the tone slip (xiāng) is now a retry, then reveal: miss
  await page.getByTestId("settings").click();
  await page.getByTestId("strict").check();
  await shot(page, "app-settings");
  await page.keyboard.press("Escape");
  await listening(page);
  await say(page, "想");
  await expect(status(page)).toHaveText("Close: a tone is off. Try again.");
  await expect(page.getByTestId("card")).not.toHaveClass(/revealed/);
  await page.keyboard.press("Space");
  await expect(page.getByTestId("card")).toHaveClass(/miss/);
  await page.keyboard.press("Space");

  // 知道: mute the mic; speaking does nothing. Unmute, answer (tone slip, strict), reveal and override
  await expect(hanzi(page)).toHaveText("知道");
  await page.keyboard.press("m");
  await expect(status(page)).toContainText("Microphone off");
  await say(page, "知道");
  await page.waitForTimeout(1200);
  await expect(status(page)).toContainText("Microphone off");
  await page.keyboard.press("m");
  await listening(page);
  await say(page, "知道");
  await expect(status(page)).toHaveText("Close: a tone is off. Try again.");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("1");
  await page.keyboard.press("Enter");

  // 懂: strict off again, so the tone slip counts
  await expect(hanzi(page)).toHaveText("懂");
  await page.getByTestId("settings").click();
  await page.getByTestId("strict").uncheck();
  await page.keyboard.press("Escape");
  await listening(page);
  await say(page, "懂");
  await expect(status(page)).toHaveText("Right sounds. Check the tone.");
  await expect(page.getByTestId("card")).toHaveClass(/tone/);
  await expect(page.getByTestId("pinyin")).toHaveText("dǒng");
  await shot(page, "app-tone");
  await listening(page, "没关系");

  await say(page, "没关系");
  await expect(status(page)).toHaveText("Correct!");
  await listening(page, "你");
  await say(page, "你");
  await expect(status(page)).toHaveText("Correct!");

  // the summary: 8 of 10 (多 and 想 missed)
  await expect(page.getByTestId("done")).toBeVisible({ timeout: 8000 });
  await expect(page.getByTestId("done")).toContainText("8/10");
  await expect(page.getByTestId("score")).toHaveText("8/10");
  await expect(page.getByTestId("streak")).toContainText("1");
  await shot(page, "app-done");

  // it is saved: a reload shows the finished round
  await page.reload();
  await expect(page.getByTestId("done")).toContainText("8/10");

  // your words: ten met
  await page.getByRole("link", { name: "See all your words" }).click();
  await expect(page.getByRole("heading", { name: "Your words" })).toBeVisible();
  await expect(page.getByText("10 met")).toBeVisible();
  await page.getByRole("tab", { name: /Learning/ }).click();
  await expect(page.getByTestId("word-grid").locator("li")).toHaveCount(10);
  await page.getByRole("tab", { name: /All/ }).click();
  await page.getByRole("searchbox").fill("thank");
  await expect(page.getByTestId("word-grid").locator("li")).toHaveCount(1);
  await expect(page.getByTestId("word-grid")).toContainText("谢谢");
  await page.getByRole("searchbox").fill("");
  await shot(page, "app-words");

  // another round: ten new words, none from today's first round
  await page.getByRole("link", { name: "Practise" }).click();
  await page.getByTestId("another").click();
  await expect(page.getByText("Round 2 today")).toBeVisible();
  await page.getByTestId("start").click();
  await expect(hanzi(page)).toHaveText("我"); // the 11th word in the deck
  await expect(page.getByTestId("score")).toHaveText("0/0");
});

test("the app works on a phone", async ({ page }) => {
  await installFakeMic(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await devSignIn(page, "phone@example.com");
  await page.getByTestId("start").click();
  await listening(page, "贵");
  await say(page, "吗"); // wrong word for this card
  await expect(status(page)).toContainText("Not quite");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await shot(page, "app-mobile");
});

test("a blocked microphone still lets you practise by revealing", async ({ page, context }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("denied", "NotAllowedError"));
  });
  await devSignIn(page, "nomic@example.com");
  await page.getByTestId("start").click();
  await expect(status(page)).toContainText("Microphone blocked");
  await page.keyboard.press("Space");
  await expect(page.getByTestId("pinyin")).toBeVisible();
  await page.keyboard.press("1");
  await page.keyboard.press("Space");
  await expect(hanzi(page)).toHaveText("吗");
  await expect(page.getByTestId("score")).toHaveText("1/1");
  void context;
});
