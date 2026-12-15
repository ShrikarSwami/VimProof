import { expect, test } from "@playwright/test";

test("quiz: owner branch, 20 taps, contact gate, roadmap, lands in admin", async ({ page }) => {
  await page.goto("/quiz?src=e2e-story");
  await page.getByTestId("quiz-start").click();
  await page.getByTestId("aud-owner").click();

  for (let i = 0; i < 19; i++) {
    const q = page.getByTestId("quiz-q");
    await expect(q).toBeVisible();
    const before = await q.textContent();
    const chips = page.locator("button.chip");
    // Pick the 2nd option when there is one, so the numbers aren't all zeros.
    await chips.nth(Math.min(1, (await chips.count()) - 1)).click();
    if (await page.getByTestId("quiz-next").isVisible()) await page.getByTestId("quiz-next").click();
    if (i < 18) await expect(q).not.toHaveText(before ?? "");
  }

  await expect(page.getByText("Your 3-step roadmap is ready.")).toBeVisible();
  await expect(page.getByTestId("quiz-submit")).toBeDisabled();
  await page.getByLabel("Name").fill("e2e owner");
  await page.getByLabel("Phone").fill("305 555 0199");
  await page.getByTestId("quiz-consent").check();
  await page.getByTestId("quiz-submit").click();

  const rm = page.getByTestId("roadmap");
  await expect(rm).toBeVisible({ timeout: 30_000 });
  await expect(rm).toContainText("E2e's roadmap");
  await expect(rm.locator(".impact").first()).not.toBeEmpty();
  await expect(rm).toContainText("01 · This week");
  await expect(page.getByTestId("cta")).toHaveAttribute("href", /ig\.me|http/);

  await page.goto("/admin");
  await page.getByLabel("Password").fill("e2e-pass");
  await page.getByRole("button", { name: "Enter" }).click();
  await page.getByRole("button", { name: /Leads/ }).click();
  const row = page.getByTestId("leads").locator("details", { hasText: "E2e Owner" }).first();
  await expect(row).toContainText("complete");
  await expect(row).toContainText("19 answers");
  await row.locator("summary").click();
  await expect(row).toContainText("+13055550199");
  await expect(row).toContainText("source: e2e-story");

  const csv = await (await page.request.get("/api/admin/export?kind=leads&format=csv")).text();
  expect(csv).toContain("E2e Owner");
  expect(csv).toContain("owner.bottleneck");
});

test("quiz drop-off is still saved as a partial lead", async ({ page }) => {
  await page.goto("/quiz");
  await page.getByTestId("quiz-start").click();
  await page.getByTestId("aud-seller").click();
  for (let i = 0; i < 3; i++) {
    const q = page.getByTestId("quiz-q");
    const before = await q.textContent();
    await page.locator("button.chip").first().click();
    await expect(q).not.toHaveText(before ?? "");
  }
  await page.waitForTimeout(500);
  await page.goto("/admin");
  await page.getByLabel("Password").fill("e2e-pass");
  await page.getByRole("button", { name: "Enter" }).click();
  await page.getByRole("button", { name: /Leads/ }).click();
  await expect(page.getByTestId("leads").locator("details", { hasText: "seller" }).filter({ hasText: "partial" }).filter({ hasText: "3 answers" }).first()).toBeVisible();
});

test("admin rejects a wrong password and unauthenticated exports", async ({ page, request }) => {
  const r = await request.get("/api/admin/export?kind=leads&format=csv");
  expect(r.status()).toBe(401);
  await page.goto("/admin");
  await page.getByLabel("Password").fill("wrong");
  await page.getByRole("button", { name: "Enter" }).click();
  await expect(page.getByText("Wrong password.")).toBeVisible();
});
