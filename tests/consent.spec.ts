import { expect, test, type Page } from "@playwright/test";

/**
 * The cookie question (public/consent.js). On a local server it shows only
 * with ?cookies=1, so other tests never meet it. Google's address is stubbed:
 * nothing leaves the machine.
 */
async function countGoogle(page: Page) {
  const calls: string[] = [];
  await page.route(/googletagmanager\.com|google-analytics\.com/, (route) => {
    calls.push(route.request().url());
    return route.fulfill({ contentType: "text/javascript", body: "" });
  });
  return calls;
}

const question = (page: Page) => page.getByRole("region", { name: "Cookies" });
const answer = (page: Page) =>
  page.evaluate(() => localStorage.getItem("as-consent"));

for (const path of ["/", "/jobs", "/pricing"])
  test(`Google starts only after a yes on ${path}`, async ({ page }) => {
    const calls = await countGoogle(page);
    await page.goto(`${path}?cookies=1&ga_test=1`);
    await expect(question(page)).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(calls).toEqual([]);

    await question(page).getByRole("button", { name: "Yes" }).click();
    await expect(question(page)).toBeHidden();
    await expect.poll(() => calls.length).toBe(1);

    // Remembered: not asked again, and Google starts by itself.
    await page.reload();
    await expect.poll(() => calls.length).toBe(2);
    await expect(question(page)).toBeHidden();
  });

test("No is kept, and the privacy page can change the answer", async ({
  page,
}) => {
  const calls = await countGoogle(page);
  await page.goto("/privacy?cookies=1&ga_test=1");
  await question(page).getByRole("button", { name: "No thanks" }).click();
  expect(await answer(page)).toBe("no");
  await page.reload();
  const change = page.getByRole("button", { name: "Change my cookie choice" });
  await expect(change).toBeEnabled();
  await expect(question(page)).toBeHidden();
  expect(calls).toEqual([]);

  await change.click();
  await question(page).getByRole("button", { name: "Yes" }).click();
  await expect.poll(() => calls.length).toBe(1);

  // Taking the yes back removes what Google and PostHog saved and stops them.
  await page.evaluate(() => {
    document.cookie = "_ga=1; path=/";
    document.cookie = "ph_test_posthog=1; path=/";
    localStorage.setItem("ph_test_posthog", "1");
  });
  await change.click();
  await Promise.all([
    page.waitForEvent("load"),
    question(page).getByRole("button", { name: "No thanks" }).click(),
  ]);
  await expect(change).toBeEnabled();
  expect(await answer(page)).toBe("no");
  expect(
    await page.evaluate(
      () => document.cookie + String(localStorage.getItem("ph_test_posthog")),
    ),
  ).not.toMatch(/_ga|ph_test_posthog/);
  expect(calls.length).toBe(1);
});

test("The pricing page has no postal address; the policy pages do", async ({
  page,
}) => {
  await page.goto("/pricing");
  await expect(
    page.getByText("For people who want to apply to new jobs first."),
  ).toBeVisible();
  await expect(page.getByText(/is operated by/)).not.toContainText("465449");
  await page.goto("/terms");
  await expect(page.getByText(/is operated by/)).toContainText("465449");
});
