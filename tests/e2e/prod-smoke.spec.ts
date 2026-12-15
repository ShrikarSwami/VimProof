import { expect, test, type Page } from "@playwright/test";

// Writes one proof and one quiz lead through the real UI on a live deploy, and checks the server
// accepted each write. Only runs with E2E_BASE_URL set. Rows are named "Zztest ..." so they're easy to delete:
//   delete from public.submissions where name like 'Zztest%';   -- answers rows go with it (cascade)
//   delete from public.leads where name like 'Zztest%' or data->>'source' = 'smoke-test';
test.skip(!process.env.E2E_BASE_URL, "prod smoke only runs against E2E_BASE_URL");

async function take(page: Page) {
  await page.getByTestId("record").click();
  await page.waitForTimeout(1200);
  await page.getByTestId("record").click();
  await expect(page.getByTestId("review")).toBeVisible();
  await page.getByTestId("keep").click();
}

test("prod: proof submission saves (submissions + answers) and the video uploads", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto("/proof");
  await page.getByLabel("Your name").fill("zztest proofcheck");
  await page.getByLabel("Amount in dollars").fill("1");
  await page.getByTestId("proof-consent").check();
  await page.getByRole("button", { name: "Next" }).click();
  await page.waitForFunction(() => ((document.querySelector("[data-testid=live]") as HTMLVideoElement)?.readyState ?? 0) >= 2);
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/submissions") && r.request().method() === "POST", { timeout: 180_000 });
  for (let i = 0; i < 6; i++) await take(page);
  const res = await saved;
  expect(res.status()).toBe(200);
  console.log("submission id:", (await res.json()).id);
  await expect(page.getByTestId("final-video")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("saved")).toHaveText("Saved to the playbook");
  // Needs the "videos" storage bucket from schema.sql. Soft, so a missing bucket reports without hiding the rest.
  await expect.soft(page.getByTestId("share-status"), "video upload to Supabase Storage").toHaveText("Link ready", { timeout: 60_000 });
});

test("prod: quiz lead saves and reads back (leads)", async ({ page }) => {
  await page.goto("/quiz?src=smoke-test");
  const created = page.waitForResponse((r) => r.url().endsWith("/api/leads") && r.request().method() === "POST");
  await page.getByTestId("quiz-start").click();
  await page.getByTestId("aud-owner").click();
  const lead = await created;
  expect(lead.status()).toBe(200);
  console.log("lead id:", (await lead.json()).id);
  for (let i = 0; i < 19; i++) {
    const q = page.getByTestId("quiz-q");
    const before = await q.textContent();
    const chips = page.locator("button.chip");
    await chips.nth(Math.min(1, (await chips.count()) - 1)).click();
    if (await page.getByTestId("quiz-next").isVisible()) await page.getByTestId("quiz-next").click();
    if (i < 18) await expect(q).not.toHaveText(before ?? "");
  }
  await page.getByLabel("Name").fill("zztest quizcheck");
  await page.getByLabel("Phone").fill("305 555 0100");
  await page.getByTestId("quiz-consent").check();
  const roadmap = page.waitForResponse((r) => /\/api\/leads\/[^/]+\/roadmap$/.test(r.url()));
  await page.getByTestId("quiz-submit").click();
  expect((await roadmap).status()).toBe(200); // the server reads the lead back from the DB to build this
  await expect(page.getByTestId("roadmap")).toContainText("Zztest's roadmap");
});
