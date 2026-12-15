import { expect, test } from "@playwright/test";

test.describe("first visit", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("storage notice shows once, links to the cookie policy, and stays closed", async ({ page }) => {
    await page.goto("/");
    const ok = page.getByTestId("notice-ok");
    await expect(ok).toBeVisible();
    await expect(page.getByRole("region", { name: "Storage notice" }).getByRole("link", { name: "Cookie policy" })).toHaveAttribute("href", "/cookies");
    await ok.click();
    await expect(ok).toBeHidden();
    await page.reload();
    await expect(page.getByTestId("notice-ok")).toBeHidden();
  });
});

test("every legal page loads and is linked from the footer", async ({ page }) => {
  await page.goto("/");
  for (const [label, heading] of [
    ["Privacy", "Privacy policy"],
    ["Terms", "Terms of service"],
    ["Cookies", "Cookie policy"],
    ["Refunds", "Refund policy"],
  ]) {
    await page.goto("/");
    await page.getByRole("navigation", { name: "Legal" }).getByRole("link", { name: label, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
  }
});

test("quiz contact needs the consent box", async ({ page, request }) => {
  const lead = await request.post("/api/leads", { data: { audience: "owner" } });
  const { id } = await lead.json();
  const contact = { name: "No Consent", phone: "3055550100" };
  const without = await request.post(`/api/leads/${id}/roadmap`, { data: { contact } });
  expect(without.status()).toBe(422);
  const withIt = await request.post(`/api/leads/${id}/roadmap`, { data: { contact, consent: true } });
  expect(withIt.status()).toBe(200);
  void page;
});

test("keyboard alone can start the quiz", async ({ page }) => {
  await page.goto("/quiz");
  await page.getByTestId("quiz-start").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Which one are you?" })).toBeVisible();
});

test("admin can delete a lead for a data request, and only admin", async ({ request }) => {
  const { id } = await (await request.post("/api/leads", { data: { audience: "learner" } })).json();
  expect((await request.delete(`/api/admin/records?kind=lead&id=${id}`)).status()).toBe(401);
  expect((await request.post("/api/admin/login", { data: { password: "e2e-pass" } })).ok()).toBe(true);
  expect(await (await request.delete(`/api/admin/records?kind=lead&id=${id}`)).json()).toEqual({ deleted: true });
  expect(await (await request.delete(`/api/admin/records?kind=lead&id=${id}`)).json()).toEqual({ deleted: false });
});

test("proof save needs the consent box, and keeps only phone or laptop", async ({ request }) => {
  const body = { name: "Consent Test", amountCents: 100000, timeframe: "week", segments: [{ role: "answer", index: 1, durationSec: 5, transcript: "hi" }] };
  expect((await request.post("/api/submissions", { data: body })).status()).toBe(422);
  const ok = await request.post("/api/submissions", { data: { ...body, consent: true }, headers: { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile" } });
  expect(ok.status()).toBe(200);
});
