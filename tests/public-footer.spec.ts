import { expect, test } from "@playwright/test";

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
