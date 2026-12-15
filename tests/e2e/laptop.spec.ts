import { devices, expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

// Laptop path: desktop Chrome, landscape fake webcam. Same 9:16 frame, phone nudge beside it, link-first sharing.
test.use({ ...devices["Desktop Chrome"], channel: "chrome", viewport: { width: 1280, height: 800 }, permissions: ["camera", "microphone", "clipboard-read", "clipboard-write"] });

const shots = process.env.SCREENS_DIR;
const shot = async (page: Page, name: string) => {
  if (!shots) return;
  fs.mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: path.join(shots, `laptop-${name}.png`) });
};

test("laptop: frame + side nudge, WYSIWYG crop, 6 clips, 9:16 render, boss link, tagged laptop", async ({ page }) => {
  test.setTimeout(420_000);
  await page.goto("/proof");

  // Recommendation beside the frame, never a wall.
  const nudge = page.getByTestId("phone-nudge");
  await expect(nudge).toContainText("Best on your phone");
  await expect(nudge).toContainText("Story clips are vertical, phone footage just looks right.");
  await expect(page.getByTestId("phone-qr").locator("svg")).toBeVisible();
  await expect(page.getByTestId("phone-qr")).toContainText("/proof");
  const frame0 = (await page.getByTestId("frame").boundingBox())!;
  expect((await nudge.boundingBox())!.x).toBeGreaterThan(frame0.x + frame0.width);
  await shot(page, "1-info");
  await page.getByTestId("use-laptop").click();
  await expect(nudge).toHaveCount(0);

  await page.getByLabel("Your name").fill("e2e laptop rep");
  await page.getByLabel("Amount in dollars").fill("3,210");
  await page.getByTestId("proof-consent").check();
  await page.getByRole("button", { name: "Next" }).click();

  // Landscape webcam, center-cropped inside the centered 9:16 frame: what you see is the export's crop.
  await page.waitForFunction(() => ((document.querySelector("[data-testid=live]") as HTMLVideoElement)?.videoWidth ?? 0) > 0);
  const live = page.getByTestId("live");
  const cam = await live.evaluate((v: HTMLVideoElement) => ({ w: v.videoWidth, h: v.videoHeight, fit: getComputedStyle(v).objectFit }));
  expect(cam.w).toBeGreaterThan(cam.h);
  expect(cam.fit).toBe("cover");
  const frame = (await page.getByTestId("frame").boundingBox())!;
  expect(frame.width / frame.height).toBeCloseTo(9 / 16, 2);
  expect(await live.boundingBox()).toEqual(frame);
  expect(frame.x + frame.width / 2).toBeCloseTo(640, 0);
  await expect(page.getByTestId("clip-count")).toContainText("Clip 1");
  await shot(page, "2-intro");

  for (let i = 0; i < 6; i++) {
    await page.getByTestId("record").click();
    await page.waitForTimeout(i === 0 ? 1500 : 1200);
    await page.getByTestId("record").click();
    await expect(page.getByTestId("review")).toBeVisible();
    await page.getByTestId("keep").click();
  }

  const out = page.getByTestId("final-video");
  await expect(out).toBeVisible({ timeout: 120_000 });
  await expect(page.getByTestId("saved")).toHaveText("Saved to the playbook", { timeout: 15_000 });
  await expect(page.getByTestId("save-video")).toHaveText("Save to computer");
  const dims = await out.evaluate(async (v: HTMLVideoElement) => {
    if (!v.videoWidth) await new Promise((r) => v.addEventListener("loadedmetadata", r, { once: true }));
    return { w: v.videoWidth, h: v.videoHeight };
  });
  expect(dims).toEqual({ w: 720, h: 1280 });

  // Send to boss on a laptop = a link on the clipboard, shown on screen too.
  await expect(page.getByTestId("share-status")).toHaveText("Link ready", { timeout: 30_000 });
  await page.getByTestId("send-boss").click({ timeout: 15_000 });
  const link = page.getByTestId("share-link");
  await expect(link).toHaveValue(/\/v\/sub_[a-z0-9]+$/);
  const url = await link.inputValue();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);
  await shot(page, "3-final");

  // Download works.
  const dl = page.waitForEvent("download");
  await page.getByTestId("save-video").click();
  expect((await dl).suggestedFilename()).toMatch(/^vimproof-e2e-laptop-rep\.(mp4|webm)$/);

  await page.goto(url);
  await page.waitForFunction(() => ((document.querySelector("[data-testid=watch-video]") as HTMLVideoElement)?.videoWidth ?? 0) > 0);
  await expect(page.getByTestId("watch-amount-wide")).toHaveText("$3,210");
  await shot(page, "4-watch");

  // Admin sees what it was recorded on.
  await page.goto("/admin");
  await page.getByLabel("Password").fill("e2e-pass");
  await page.getByRole("button", { name: "Enter" }).click();
  await expect(page.getByTestId("device-split")).toContainText("laptop");
  const row = page.getByTestId("subs").locator("details", { hasText: "E2e Laptop Rep" }).first();
  await row.locator("summary").click();
  await expect(row).toContainText("· laptop ·");
  const csv = await (await page.request.get("/api/admin/export?kind=submissions&format=csv")).text();
  expect(csv.split("\n")[0]).toContain("device_type");
  expect(csv).toMatch(/E2e Laptop Rep[^\n]*laptop/);
});
