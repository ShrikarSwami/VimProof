import { expect, test, type Page } from "@playwright/test";
import path from "node:path";

async function info(page: Page, name: string, amount: string) {
  await page.goto("/proof");
  await page.getByLabel("Name on the card").fill(name);
  await page.getByLabel("Amount in dollars").fill(amount);
  await page.getByRole("button", { name: "This week" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByTestId("question")).toBeVisible();
}

async function recordTake(page: Page, ms: number) {
  await page.getByTestId("record").click();
  await page.waitForTimeout(ms);
  await page.getByTestId("record").click();
  await expect(page.getByTestId("after")).toBeVisible();
}

test("record flow: clip, nudge, wrap, hook, captions, render, saved, in admin", async ({ page }) => {
  await info(page, "e2e collin west", "5,082");
  await expect(page.getByTestId("question")).toHaveText("Tell me about the last deal that almost died on you.");
  await page.getByTestId("ready").click();

  // Clip 1: short, so the nudge shows once.
  await expect(page.getByTestId("cue")).toHaveText("Set the scene. Who were you talking to?");
  await page.waitForFunction(() => {
    const v = document.querySelector("video");
    return !!v && v.readyState >= 2;
  });
  await recordTake(page, 2500);
  await expect(page.getByText("What was happening right before it went bad?")).toBeVisible();

  // Add to it: records a second take under the nudge.
  await page.getByRole("button", { name: "Add to it" }).click();
  await expect(page.getByTestId("cue")).toHaveText("What was happening right before it went bad?");
  await recordTake(page, 1500);

  // Wrap after clip 1 -> no LLM, so straight to the hook.
  await page.getByRole("button", { name: "Wrap it" }).click();
  await expect(page.getByTestId("cue")).toHaveText("In one sentence, tell me the wildest part of that story.");
  await recordTake(page, 2000);
  await page.getByRole("button", { name: "Done" }).click();

  // Captions: no Whisper key. Fill them by hand.
  await expect(page.getByRole("heading", { name: "Check your words." })).toBeVisible({ timeout: 20_000 });
  const boxes = page.locator("textarea");
  await expect(boxes).toHaveCount(3);
  await boxes.nth(0).fill("He said we lost the deal. I said wait.");
  await boxes.nth(1).fill("I called him back the same day.");
  await boxes.nth(2).fill("Owner hung up on me twice and still signed.");
  await page.getByTestId("captions-next").click();

  // Review: proof card renders, then burn the video.
  await expect(page.getByAltText("Proof card preview")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("$5,082").first()).toBeVisible();
  await page.getByTestId("make").click();
  await expect(page.getByTestId("final-video")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("saved")).toHaveText("Saved to the playbook", { timeout: 15_000 });

  const size = await page.getByTestId("final-video").evaluate(async (v: HTMLVideoElement) => (await (await fetch(v.src)).blob()).size);
  expect(size).toBeGreaterThan(20_000);

  // Admin sees it, with segments and transcript.
  await page.goto("/admin");
  await page.getByLabel("Password").fill("e2e-pass");
  await page.getByRole("button", { name: "Enter" }).click();
  const row = page.getByTestId("subs").locator("details", { hasText: "E2e Collin West" }).first();
  await expect(row).toBeVisible();
  await expect(row).toContainText("$5,082");
  await row.locator("summary").click();
  await expect(row).toContainText("Owner hung up on me twice and still signed.");
  await expect(row).toContainText("hook");

  const csv = await page.request.get("/api/admin/export?kind=submissions&format=csv");
  expect(csv.ok()).toBe(true);
  expect(await csv.text()).toContain("E2e Collin West");
  const jsonl = await page.request.get("/api/admin/export?kind=playbook");
  expect(await jsonl.text()).toContain("He said we lost the deal. I said wait.");
});

test("upload fallback: pick a file, caption it, render it, saved", async ({ page }) => {
  await info(page, "e2e uploader", "2.5k");
  await page.getByTestId("upload").setInputFiles(path.join(__dirname, "../fixtures/upload.mp4"));
  await expect(page.getByRole("heading", { name: "Check your words." })).toBeVisible({ timeout: 20_000 });
  await page.locator("textarea").first().fill("Uploaded from the camera roll.");
  await page.getByTestId("captions-next").click();
  await expect(page.getByText("$2,500").first()).toBeVisible();
  await page.getByTestId("make").click();
  await expect(page.getByTestId("final-video")).toBeVisible({ timeout: 60_000 });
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
