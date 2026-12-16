import { expect, test, type Page } from "@playwright/test";
import path from "node:path";

async function info(page: Page, name: string, amount: string) {
  await page.goto("/proof");
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Amount in dollars").fill(amount);
  await page.getByTestId("proof-consent").check();
  await page.getByRole("button", { name: "This week" }).click();
  await page.getByRole("button", { name: "Next" }).click();
}

async function record(page: Page, ms: number) {
  await page.getByTestId("record").click();
  await page.waitForTimeout(ms);
  await page.getByTestId("record").click();
  await expect(page.getByTestId("review")).toBeVisible();
}

test("phone: one clip per question in the 9:16 frame, auto cut, send to boss, share link, admin", async ({ page }) => {
  test.setTimeout(420_000);
  // Record what the share sheet would get.
  await page.addInitScript(() => {
    const w = window as unknown as { __shared: string[] };
    w.__shared = [];
    navigator.canShare = () => true;
    navigator.share = async (d?: ShareData) => {
      w.__shared.push(...(d?.files ?? []).map((f) => `${f.name}:${f.size}`));
    };
  });
  await info(page, "e2e collin west", "5,082");
  await expect(page.getByTestId("phone-nudge")).toHaveCount(0); // phones never see the laptop nudge

  // The camera lives only inside the 9:16 frame. No full-screen webcam.
  await expect(page.getByText("Let’s begin", { exact: true })).toBeVisible();
  await expect(page.getByTestId("upload-instead")).toBeVisible();
  await expect(page.getByTestId("cue")).toHaveText("Introduce yourself.");
  await page.waitForFunction(() => ((document.querySelector("[data-testid=live]") as HTMLVideoElement)?.readyState ?? 0) >= 2);
  const vp = page.viewportSize()!;
  const frame = (await page.getByTestId("frame").boundingBox())!;
  const live = (await page.getByTestId("live").boundingBox())!;
  expect(frame.width / frame.height).toBeCloseTo(9 / 16, 2);
  expect(live).toEqual(frame);
  expect(frame.width).toBeLessThanOrEqual(vp.width);
  expect(frame.height).toBeLessThan(vp.height);

  // A straight vertical camera, fully zoomed out: the widest (full 4:3 sensor) picture the
  // camera draws, picked by the real picture, not its reported size.
  await page.waitForFunction(() => ((document.querySelector("[data-testid=live]") as HTMLVideoElement)?.videoHeight ?? 0) > 0);
  const shape = await page.getByTestId("live").evaluate((v: HTMLVideoElement) => ({ w: v.videoWidth, h: v.videoHeight }));
  expect(shape.h).toBeGreaterThan(shape.w);
  // Camera controls: phones start in Full frame (whole picture, nothing cut), and can switch to Fill.
  const fit = page.getByTestId("fit");
  const objectFit = () => page.getByTestId("live").evaluate((v) => getComputedStyle(v).objectFit);
  await expect(fit).toHaveAttribute("aria-pressed", "true");
  await expect(fit).toHaveText("Full frame");
  expect(await objectFit()).toBe("contain");
  await fit.click();
  await expect(fit).toHaveText("Fill");
  expect(await objectFit()).toBe("cover");
  await fit.click();
  // Zoom starts fully out (1x) and works with or without hardware zoom: the test camera has
  // none, so this is the digital fallback.
  const zoomBar = page.getByTestId("zoom");
  await expect(zoomBar).toBeVisible();
  await expect(zoomBar.getByRole("button", { name: "Zoom 1x" })).toHaveAttribute("aria-pressed", "true");
  const scaleY = () => page.getByTestId("live").evaluate((v) => new DOMMatrix(getComputedStyle(v).transform).d);
  expect(await scaleY()).toBeCloseTo(1, 1);
  await zoomBar.getByRole("button", { name: "Zoom 2x" }).click();
  await expect(zoomBar.getByRole("button", { name: "Zoom 2x" })).toHaveAttribute("aria-pressed", "true");
  expect(await scaleY()).toBeCloseTo(2, 1);
  await zoomBar.getByRole("button", { name: "Zoom 1x" }).click();
  expect(await scaleY()).toBeCloseTo(1, 1);
  // Flip swaps front and back cameras. The test device has a single camera, so there's nothing to flip to.
  await expect(page.getByTestId("flip")).toHaveCount(0);
  // No example answer under the prompt, and the question can be read aloud.
  await expect(page.getByTestId("prompt")).not.toContainText("Like:");
  await expect(page.getByTestId("read-aloud")).toBeVisible();

  // Intro: record, watch back with the amount band, retake, record again, keep.
  await record(page, 1500);
  await expect(page.getByTestId("band")).toContainText("$5,082");
  await page.getByTestId("retake").click();
  await expect(page.getByTestId("cue")).toHaveText("Introduce yourself.");
  await record(page, 1500);
  await page.getByTestId("keep").click();

  // Q1: swap works before recording; a short answer gets the deeper-question tip.
  const cue = page.getByTestId("cue");
  const before = await cue.textContent();
  await page.getByTestId("swap").click();
  await expect(cue).not.toHaveText(before ?? "");
  await expect(page.getByText("Question 01 / 05")).toBeVisible();
  const qTexts: string[] = [];
  for (let i = 0; i < 5; i++) {
    qTexts.push((await cue.textContent()) ?? "");
    await record(page, 1200);
    if (i === 0) await expect(page.getByTestId("short-tip")).toBeVisible();
    await expect(page.getByTestId("keep")).toHaveText(i < 4 ? "Keep · Next" : "Keep · Finish");
    await page.getByTestId("keep").click();
  }

  // Straight into processing, then the finished video in the same frame.
  await expect(page.getByTestId("processing")).toBeVisible();
  await expect(page.getByTestId("build-ring")).toBeVisible();
  const upload = page.waitForRequest((r) => r.url().endsWith("/api/videos") && r.method() === "POST", { timeout: 120_000 });
  await expect(page.getByTestId("final-video")).toBeVisible({ timeout: 120_000 });
  const subId = (await upload).postDataJSON().id as string;
  await expect(page.getByTestId("saved")).toHaveText("Saved to the playbook", { timeout: 15_000 });
  await expect(page.getByTestId("share-status")).toHaveText("Link ready", { timeout: 30_000 });
  const size = await page.getByTestId("final-video").evaluate(async (v: HTMLVideoElement) => (await (await fetch(v.src)).blob()).size);
  expect(size).toBeGreaterThan(50_000);

  // Send to boss on a phone = the share sheet with the video file.
  await page.getByTestId("send-boss").click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __shared: string[] }).__shared)).toEqual([expect.stringMatching(/^vimproof-e2e-collin-west\.(mp4|webm):\d+$/)]);
  await expect(page.getByTestId("save-video")).toHaveText("Save to phone");

  // Fix captions and re-cut.
  await page.getByTestId("fix-captions").click();
  const boxes = page.locator("textarea");
  await expect(boxes).toHaveCount(6);
  await boxes.nth(0).fill("Hey, I'm Collin West. I've been at Valon Marqs for 2 days.");
  await boxes.nth(1).fill("He said we lost the deal. I said wait.");
  await page.getByTestId("recut").click();
  await expect(page.getByTestId("final-video")).toBeVisible({ timeout: 120_000 });
  await expect(page.getByTestId("share-status")).toHaveText("Link ready", { timeout: 30_000 });

  // One short.
  await page.getByTestId("short-make-1").click();
  await expect(page.getByTestId("short-share-1")).toBeVisible({ timeout: 60_000 });

  // The boss's link plays the stored video.
  await page.goto(`/v/${subId}`);
  await expect(page.getByTestId("watch-amount")).toHaveText("$5,082");
  await page.waitForFunction(() => ((document.querySelector("[data-testid=watch-video]") as HTMLVideoElement)?.videoWidth ?? 0) > 0);
  expect(await page.getByTestId("watch-video").evaluate((v: HTMLVideoElement) => [v.videoWidth, v.videoHeight])).toEqual([720, 1280]);
  await page.goto("/v/sub_doesnotexist0");
  await expect(page.getByTestId("watch-missing")).toBeVisible();

  // Admin: 6 clips, tagged phone, playbook rows by question.
  await page.goto("/admin");
  await page.getByLabel("Password").fill("e2e-pass");
  await page.getByRole("button", { name: "Enter" }).click();
  const row = page.getByTestId("subs").locator("details", { hasText: "E2e Collin West" }).first();
  await expect(row).toContainText("$5,082");
  await row.locator("summary").click();
  await expect(row).toContainText("6 clips · phone ·");
  await expect(row).toContainText("I've been at Valon Marqs for 2 days.");
  const csv = await (await page.request.get("/api/admin/export?kind=playbook&format=csv")).text();
  expect(csv).toContain("He said we lost the deal. I said wait.");
  expect(csv).toContain(qTexts[0].replace(/"/g, '""').slice(0, 30));
  expect(csv).not.toContain("I've been at Valon Marqs for 2 days."); // intro isn't playbook data
});

test("upload fallback: one file becomes opener + video + proof card", async ({ page }) => {
  await info(page, "e2e uploader", "2.5k");
  await expect(page.getByRole("button", { name: "Upload a video instead" })).toBeVisible();
  // Hold the local model request so we can inspect the processing animation.
  let resume!: () => void;
  const pending = new Promise<void>((resolve) => { resume = resolve; });
  await page.route("**/speech/*.zip", async (route) => {
    await pending;
    await route.continue();
  });
  await page.getByTestId("upload").setInputFiles(path.join(__dirname, "../fixtures/upload.mp4"));
  const art = page.getByTestId("build-ring");
  await expect(art).toBeVisible();
  await expect(page.getByTestId("processing")).toContainText("Building your video");
  const motions = () => art.evaluate((svg) => svg.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length);
  await expect.poll(motions).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(motions).toBe(0);
  resume();
  await expect(page.getByRole("progressbar", { name: "Building your video" })).toBeVisible();
  await expect(page.getByTestId("final-video")).toBeVisible({ timeout: 90_000 });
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
  await expect(page.getByRole("heading", { name: "Let it see you." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Upload a video" })).toBeVisible();
  await ctx.close();
});

test("refreshing the proof flow goes back to the home page", async ({ page }) => {
  await page.goto("/proof");
  await expect(page.getByLabel("Your name")).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("link", { name: /post your proof/i })).toBeVisible();
  // Coming from home is a normal visit, so the form opens as usual.
  await page.getByRole("link", { name: /post your proof/i }).click();
  await expect(page.getByLabel("Your name")).toBeVisible();
});

test("Back on the proof form goes home, even opened straight from a link", async ({ page }) => {
  await page.goto("/proof"); // fresh tab, like tapping the link in a text: no history to go back to
  await page.getByTestId("proof-back").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("link", { name: /post your proof/i })).toBeVisible();
});
