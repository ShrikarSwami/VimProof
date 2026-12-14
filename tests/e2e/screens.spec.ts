import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

// Visual pass + render dump. Only runs with SCREENS_DIR set: SCREENS_DIR=/tmp/x npx playwright test screens
const dir = process.env.SCREENS_DIR;
test.skip(!dir, "set SCREENS_DIR to capture screens");

test("capture every screen and the rendered video", async ({ page }) => {
  test.setTimeout(240_000);
  const shot = (n: string) => page.screenshot({ path: path.join(dir!, `${n}.png`) });
  await page.goto("/");
  await page.waitForTimeout(900);
  await shot("01-home");
  await page.goto("/proof");
  await page.getByLabel("Your name").fill("Riker Pratt");
  await page.getByLabel("Amount in dollars").fill("5554");
  await shot("02-info");
  await page.getByRole("button", { name: "Next" }).click();
  await page.waitForTimeout(700);
  await shot("03-plan");
  await page.getByTestId("ready").click();
  await page.waitForFunction(() => (document.querySelector("video")?.readyState ?? 0) >= 2);
  await shot("04-record-intro");
  const rec = async (ms: number) => {
    await page.getByTestId("record").click();
    await page.waitForTimeout(ms);
    await page.getByTestId("record").click();
    await expect(page.getByTestId("after")).toBeVisible();
  };
  await rec(2500);
  await page.getByRole("button", { name: /Next · question/ }).click();
  await shot("05-record-q1");
  for (let i = 0; i < 5; i++) {
    await rec(i === 0 ? 3000 : 1500);
    if (i === 0) await shot("06-nudge");
    await page.getByRole("button", { name: i < 4 ? "Next" : "Finish", exact: true }).click();
  }
  await expect(page.getByRole("heading", { name: "Check your words." })).toBeVisible({ timeout: 20_000 });
  const boxes = page.locator("textarea");
  await boxes.nth(0).fill("Hey, I'm Riker Pratt. I've been at Valon Marqs for 2 days.");
  await boxes.nth(1).fill("He said we already have a guy. I said cool, how fast does he call back? 12 minutes later he signed.");
  await shot("07-captions");
  await page.getByTestId("captions-next").click();
  await page.waitForTimeout(1500);
  await shot("08-review");
  await page.getByTestId("make").click();
  await page.waitForTimeout(1200);
  await shot("09-render");
  await expect(page.getByTestId("final-video")).toBeVisible({ timeout: 90_000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(dir!, "10-done.png"), fullPage: true });
  const b64 = await page.getByTestId("final-video").evaluate(async (v: HTMLVideoElement) => {
    const blob = await (await fetch(v.src)).blob();
    const buf = new Uint8Array(await blob.arrayBuffer());
    let s = "";
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return { type: blob.type, data: btoa(s) };
  });
  fs.writeFileSync(path.join(dir!, `render.${b64.type.includes("mp4") ? "mp4" : "webm"}`), Buffer.from(b64.data, "base64"));

  await page.goto("/quiz");
  await page.waitForTimeout(800);
  await shot("11-quiz-hook");
  await page.getByTestId("quiz-start").click();
  await shot("12-quiz-audience");
  await page.getByTestId("aud-owner").click();
  await page.waitForTimeout(500);
  await shot("13-quiz-q1");
  const picks = [0, 2, 2, 1, 1, 1, 0, 1, 2, 2, 1, 1, 4, 1, 1, 1, 2, 1, 1];
  for (let i = 0; i < 19; i++) {
    const chips = page.locator("button.chip");
    await chips.nth(Math.min(picks[i], (await chips.count()) - 1)).click();
    if (i === 6) await shot("14-quiz-multi");
    if (await page.getByTestId("quiz-next").isVisible()) await page.getByTestId("quiz-next").click();
    await page.waitForTimeout(260);
  }
  await page.getByLabel("Name").fill("Dana Lopez");
  await page.getByLabel("Phone").fill("3055550100");
  await shot("15-quiz-teaser");
  await page.getByTestId("quiz-submit").click();
  await expect(page.getByTestId("roadmap")).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(dir!, "16-roadmap-full.png"), fullPage: true });

  await page.goto("/admin");
  await page.getByLabel("Password").fill("e2e-pass");
  await page.getByRole("button", { name: "Enter" }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(dir!, "17-admin.png"), fullPage: true });
});
