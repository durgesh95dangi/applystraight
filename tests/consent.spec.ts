import { expect, test, type Page } from "@playwright/test";

/**
 * The cookie question (public/consent.js) opens only from the privacy page
 * (Durga, 29 Dec 2026). Google's address is stubbed: nothing leaves the
 * machine.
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
  test(`No cookie question and no Google on ${path}, unless the person said yes before`, async ({
    page,
  }) => {
    const calls = await countGoogle(page);
    await page.goto(`${path}?ga_test=1`);
    await page.waitForLoadState("networkidle");
    await expect(question(page)).toHaveCount(0);
    expect(calls).toEqual([]);
    expect(await answer(page)).toBeNull();

    await page.evaluate(() => localStorage.setItem("as-consent", "yes"));
    await page.reload();
    await expect.poll(() => calls.length).toBe(1);
    await expect(question(page)).toHaveCount(0);
  });

for (const path of ["/", "/about", "/pricing", "/explore", "/privacy"])
  test(`Nothing under the footer on ${path}, also in a very tall or wide window`, async ({
    page,
  }) => {
    for (const size of [null, [1440, 6000], [2560, 1300]] as const) {
      if (size) await page.setViewportSize({ width: size[0], height: size[1] });
      await page.goto(path);
      const footer = page.locator("footer").last();
      await expect(footer).toBeVisible();
      // The space under the footer, and the page's sideways scroll.
      const space = () =>
        footer.evaluate((element) => [
          // A fraction of a pixel is rounding, not space.
          Math.abs(
            Math.round(
              document.documentElement.scrollHeight -
                window.scrollY -
                element.getBoundingClientRect().bottom,
            ),
          ),
          Math.max(
            0,
            document.documentElement.scrollWidth - window.innerWidth - 1,
          ),
        ]);
      await expect.poll(space).toEqual([0, 0]);
    }
  });

test("No is kept, and the privacy page can change the answer", async ({
  page,
}) => {
  const calls = await countGoogle(page);
  await page.goto("/privacy?ga_test=1");
  const change = page.getByRole("button", { name: "Change my cookie choice" });
  await expect(change).toBeEnabled();
  await expect(question(page)).toBeHidden();
  await change.click();
  await question(page).getByRole("button", { name: "No thanks" }).click();
  expect(await answer(page)).toBe("no");
  await page.reload();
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
    page.getByText("For people who are ready to apply."),
  ).toBeVisible();
  await expect(page.getByText(/465449/)).toHaveCount(0);
  await page.goto("/terms");
  await expect(page.getByText(/is operated by/)).toContainText("465449");
});
