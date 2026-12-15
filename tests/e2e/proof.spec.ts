import { expect, test, type Page } from "@playwright/test";
import path from "node:path";

async function info(page: Page, name: string, amount: string) {
  await page.goto("/proof");
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Amount in dollars").fill(amount);
  await page.getByRole("button", { name: "This week" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByTestId("plan")).toBeVisible();
}

async function recordTake(page: Page, ms: number) {
  await page.getByTestId("record").click();
  await page.waitForTimeout(ms);
  await page.getByTestId("record").click();
  await expect(page.getByTestId("after")).toBeVisible();
}

test("6 clips: intro + 5 questions, captions, full cut, a short, saved, in admin", async ({ page }) => {
  test.setTimeout(180_000);
  await info(page, "e2e collin west", "5,082");
  await expect(page.getByTestId("phone-nudge")).toHaveCount(0); // phones never see the laptop nudge

  // 5 questions, first one tested; swap changes a question.
  const items = page.getByTestId("plan-q");
  await expect(items).toHaveCount(5);
  const before = await items.nth(3).textContent();
  await page.getByRole("button", { name: "Swap question 4" }).click();
  await expect(items.nth(3)).not.toHaveText(before ?? "");
  const qTexts = (await items.allTextContents()).map((t) => t.replace(/^0\d/, "").replace(/Swap$/, "").trim());

  await page.getByTestId("ready").click();
  await expect(page.getByTestId("cue")).toHaveText("Introduce yourself.");
  await expect(page.getByTestId("safe-zone")).toHaveCount(0); // phone flow unchanged: no crop guide, no tip
  await expect(page.getByTestId("crop-tip")).toHaveCount(0);
  await page.waitForFunction(() => (document.querySelector("video")?.readyState ?? 0) >= 2);
  await recordTake(page, 1500);
  await page.getByRole("button", { name: /Next · question/ }).click();

  for (let i = 0; i < 5; i++) {
    await expect(page.getByTestId("cue")).toHaveText(qTexts[i]);
    await recordTake(page, 1200);
    // Short answer -> nudge shows once.
    if (i === 0) {
      await page.getByRole("button", { name: "Add to it" }).click();
      await recordTake(page, 1000);
      await page.getByRole("button", { name: /Next · question/ }).click();
    } else {
      await page.getByRole("button", { name: i < 4 ? "Next" : "Finish", exact: true }).click();
    }
  }

  await expect(page.getByRole("heading", { name: "Check your words." })).toBeVisible({ timeout: 20_000 });
  const boxes = page.locator("textarea");
  await expect(boxes).toHaveCount(7); // intro + Q1 (2 takes) + Q2-Q5
  await boxes.nth(0).fill("Hey, I'm Collin West. I've been at Valon Marqs for 2 days.");
  await boxes.nth(1).fill("He said we lost the deal. I said wait.");
  await boxes.nth(3).fill("She said she already had a guy. I asked how fast he calls back.");
  await page.getByTestId("captions-next").click();

  await expect(page.getByAltText("Proof card preview")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("cut")).toContainText("Q5");
  await page.getByTestId("make").click();
  await expect(page.getByTestId("final-video")).toBeVisible({ timeout: 90_000 });
  await expect(page.getByTestId("saved")).toHaveText("Saved to the playbook", { timeout: 15_000 });
  const size = await page.getByTestId("final-video").evaluate(async (v: HTMLVideoElement) => (await (await fetch(v.src)).blob()).size);
  expect(size).toBeGreaterThan(50_000);

  // One short.
  await page.getByTestId("short-make-1").click();
  await expect(page.getByTestId("short-share-1")).toBeVisible({ timeout: 60_000 });

  // Admin: 7 segments, playbook rows by question.
  await page.goto("/admin");
  await page.getByLabel("Password").fill("e2e-pass");
  await page.getByRole("button", { name: "Enter" }).click();
  const row = page.getByTestId("subs").locator("details", { hasText: "E2e Collin West" }).first();
  await expect(row).toContainText("$5,082");
  await row.locator("summary").click();
  await expect(row).toContainText("7 clips · phone ·");
  await expect(row).toContainText("I've been at Valon Marqs for 2 days.");

  const csv = await (await page.request.get("/api/admin/export?kind=playbook&format=csv")).text();
  expect(csv).toContain("He said we lost the deal. I said wait.");
  expect(csv).toContain(qTexts[0].replace(/"/g, '""').slice(0, 30));
  expect(csv).not.toContain("I've been at Valon Marqs for 2 days."); // intro isn't playbook data
});

test("upload fallback: one file becomes opener + video + proof card", async ({ page }) => {
  await info(page, "e2e uploader", "2.5k");
  // Hold the local model request so we can inspect the pending caption state.
  let resume!: () => void;
  const pending = new Promise<void>((resolve) => { resume = resolve; });
  await page.route("**/speech/*.zip", async (route) => {
    await pending;
    await route.continue();
  });
  await page.getByTestId("upload").setInputFiles(path.join(__dirname, "../fixtures/upload.mp4"));
  const art = page.getByTestId("editing-art");
  await expect(art).toBeVisible();
  const motions = () => art.evaluate((svg) => svg.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length);
  await expect.poll(motions).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(motions).toBe(0);
  resume();
  await expect(page.getByRole("heading", { name: "Check your words." })).toBeVisible({ timeout: 20_000 });
  await page.locator("textarea").first().fill("Uploaded from the camera roll.");
  await page.getByTestId("captions-next").click();
  await expect(page.getByText("$2,500").first()).toBeVisible();
  await page.getByTestId("make").click();
  await expect(art).toBeVisible();
  await expect(page.getByRole("progressbar")).toBeVisible();
  await expect(page.getByTestId("final-video")).toBeVisible({ timeout: 60_000 });
  await expect(art).toHaveCount(0);
  await expect(page.getByTestId("saved")).toHaveText("Saved to the playbook", { timeout: 15_000 });
});

test("camera denied shows the fix and the upload path", async ({ browser }) => {
  const ctx = await browser.newContext({ permissions: [] });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("denied", "NotAllowedError"));
  });
  await info(page, "e2e denied", "100");
  await page.getByTestId("ready").click();
  await expect(page.getByRole("heading", { name: "Let it see you." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Upload a video" })).toBeVisible();
  await ctx.close();
});
