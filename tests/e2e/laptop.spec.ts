import { devices, expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

// Laptop path: desktop Chrome, landscape fake webcam. Same flow, plus the phone nudge, the 9:16 safe zone and the crop.
test.use({ ...devices["Desktop Chrome"], channel: "chrome", viewport: { width: 1280, height: 800 } });

const shots = process.env.SCREENS_DIR;
const shot = async (page: Page, name: string) => {
  if (!shots) return;
  fs.mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: path.join(shots, `laptop-${name}.png`) });
};

async function recordTake(page: Page, ms: number) {
  await page.getByTestId("record").click();
  await page.waitForTimeout(ms);
  await page.getByTestId("record").click();
  await expect(page.getByTestId("after")).toBeVisible();
}

test("laptop: phone nudge + QR, safe-zone guide, one-time crop tip, 9:16 render, tagged laptop", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/proof");

  // Recommendation, never a wall.
  const nudge = page.getByTestId("phone-nudge");
  await expect(nudge).toContainText("Best on your phone");
  await expect(nudge).toContainText("Story clips are vertical, phone footage just looks right.");
  await page.getByRole("button", { name: "Switch to phone" }).click();
  await expect(page.getByTestId("phone-qr").locator("svg")).toBeVisible();
  await expect(page.getByTestId("phone-qr")).toContainText("/proof");
  await shot(page, "1-nudge-qr");
  await page.getByTestId("use-laptop").click();
  await expect(nudge).toHaveCount(0);

  await page.getByLabel("Your name").fill("e2e laptop rep");
  await page.getByLabel("Amount in dollars").fill("3,210");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByTestId("ready").click();

  // Landscape webcam shown whole, with the 9:16 column that survives the crop.
  await page.waitForFunction(() => (document.querySelector("video")?.videoWidth ?? 0) > 0);
  const cam = await page.locator("video").evaluate((v: HTMLVideoElement) => ({ w: v.videoWidth, h: v.videoHeight }));
  expect(cam.w).toBeGreaterThan(cam.h);
  const frame = (await page.getByTestId("laptop-frame").boundingBox())!;
  const zone = (await page.getByTestId("safe-zone").boundingBox())!;
  expect(frame.width / frame.height).toBeCloseTo(cam.w / cam.h, 1);
  expect(zone.height).toBeCloseTo(frame.height, 0);
  expect(zone.width / zone.height).toBeCloseTo(9 / 16, 2);
  expect(zone.x + zone.width / 2).toBeCloseTo(frame.x + frame.width / 2, 0); // centered, same as the render's crop

  // Warned once, then gone for the rest of the session.
  await expect(page.getByTestId("crop-tip")).toHaveText("Keep your face inside the lines, the sides get cut.");
  await shot(page, "2-record");
  await recordTake(page, 1500);
  await page.getByRole("button", { name: /Next · question/ }).click();
  await expect(page.getByTestId("crop-tip")).toHaveCount(0);
  for (let i = 0; i < 5; i++) {
    await recordTake(page, 1200);
    await page.getByRole("button", { name: i < 4 ? /Next/ : "Finish" }).first().click();
  }

  await expect(page.getByRole("heading", { name: "Check your words." })).toBeVisible({ timeout: 20_000 });
  await page.locator("textarea").first().fill("Hey, I'm the laptop rep. I've been at Valon Marqs for a week.");
  await page.getByTestId("captions-next").click();
  await page.getByTestId("make").click();
  const out = page.getByTestId("final-video");
  await expect(out).toBeVisible({ timeout: 120_000 });
  await expect(page.getByTestId("saved")).toHaveText("Saved to the playbook", { timeout: 15_000 });
  const dims = await out.evaluate(async (v: HTMLVideoElement) => {
    if (!v.videoWidth) await new Promise((r) => v.addEventListener("loadedmetadata", r, { once: true }));
    return { w: v.videoWidth, h: v.videoHeight };
  });
  expect(dims).toEqual({ w: 720, h: 1280 });
  if (shots) {
    const b64 = await out.evaluate(async (v: HTMLVideoElement) => {
      const buf = new Uint8Array(await (await fetch(v.src)).arrayBuffer());
      let s = "";
      for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      return btoa(s);
    });
    fs.writeFileSync(path.join(shots, "laptop-render.mp4"), Buffer.from(b64, "base64"));
  }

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
