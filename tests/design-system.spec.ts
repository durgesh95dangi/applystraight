import { test, expect } from "@playwright/test";
import { ESLint } from "eslint";
import { auditStylesheet } from "../scripts/check-design-tokens.mjs";

test("design reference switches themes and demonstrates accessible shared components", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/design-system");
  await expect(
    page.getByRole("heading", { name: "Design system", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Loading", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Loading", exact: true }),
  ).toHaveAttribute("aria-busy", "true");
  const light = await page.evaluate(() =>
    getComputedStyle(document.documentElement)
      .getPropertyValue("--background")
      .trim(),
  );
  await page.getByRole("switch", { name: "Dark theme", exact: true }).check();
  await expect(page.locator("html")).toHaveClass(/dark/);
  const dark = await page.evaluate(() =>
    getComputedStyle(document.documentElement)
      .getPropertyValue("--background")
      .trim(),
  );
  expect(dark).not.toBe(light);
  expect(
    await page.locator("main").evaluate((e) => getComputedStyle(e).fontFamily),
  ).toMatch(/^"?Instrument Sans/);
  await page.getByRole("button", { name: "Open popover", exact: true }).click();
  await expect(
    page.getByText("Popover content", { exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Open dialog", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Example dialog", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Open dialog", exact: true }),
  ).toBeFocused();
  await page
    .getByRole("button", { name: "Open confirmation", exact: true })
    .click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Open sheet", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Example sheet", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  const tip = page.getByRole("button", {
    name: "About Example tooltip",
    exact: true,
  });
  await tip.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  const popup = page.locator('[data-slot="tooltip-content"]:visible');
  await expect(popup).toContainText("White fixed-width tooltip");
  await expect(popup).toHaveCSS("background-color", "rgb(232, 232, 226)");
  await expect(popup).toHaveCSS("font-size", "13px");
  await page.keyboard.press("Escape");
  await page.getByRole("switch", { name: "Dark theme", exact: true }).uncheck();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await expect(page.getByRole("combobox", { name: "Choice" })).toHaveCSS(
    "height",
    "44px",
  );
  await expect(page.getByRole("combobox", { name: "Choice" })).toHaveCSS(
    "border-top-color",
    "color(srgb 0.346088 0.532873 0.436804)",
  );
  await expect(page.getByRole("button", { name: "Multi choice" })).toHaveCSS(
    "border-top-color",
    "color(srgb 0.346088 0.532873 0.436804)",
  );
  const [singleSelectStyle, multiSelectStyle] = await Promise.all([
    page.getByRole("combobox", { name: "Choice" }).evaluate((el) => {
      const st = getComputedStyle(el);
      return {
        height: st.height,
        backgroundColor: st.backgroundColor,
        borderTopColor: st.borderTopColor,
        fontWeight: st.fontWeight,
        borderRadius: st.borderRadius,
        boxShadow: st.boxShadow,
      };
    }),
    page.getByRole("button", { name: "Multi choice" }).evaluate((el) => {
      const st = getComputedStyle(el);
      return {
        height: st.height,
        backgroundColor: st.backgroundColor,
        borderTopColor: st.borderTopColor,
        fontWeight: st.fontWeight,
        borderRadius: st.borderRadius,
        boxShadow: st.boxShadow,
      };
    }),
  ]);
  expect(multiSelectStyle).toEqual(singleSelectStyle);
  await expect(
    page.getByRole("searchbox", { name: "Search field", exact: true }),
  ).toHaveCSS("height", "44px");
  await expect(
    page.getByRole("searchbox", { name: "Compact search field", exact: true }),
  ).toHaveCSS("height", "36px");
  await page.getByRole("button", { name: "Multi choice" }).click();
  await page
    .locator('[data-slot="popover-content"]')
    .getByRole("checkbox", { name: /Remote/i })
    .click();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Multi choice" }),
  ).toContainText("Remote");
  await page.getByRole("radio", { name: /Senior/i }).click();
  await expect(page.getByRole("radio", { name: /Senior/i })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  const [defaultInputBorder, invalidInputBorder, switchLabelDirection] =
    await Promise.all([
      page
        .getByRole("textbox", { name: "Default input", exact: true })
        .evaluate((el) => getComputedStyle(el).borderTopColor),
      page
        .getByRole("textbox", { name: "Invalid input", exact: true })
        .evaluate((el) => getComputedStyle(el).borderTopColor),
      page
        .locator('label:has-text("Enabled switch")')
        .evaluate((el) => getComputedStyle(el).flexDirection),
    ]);
  expect(invalidInputBorder).not.toBe(defaultInputBorder);
  expect(switchLabelDirection).toBe("row");
  await page.screenshot({
    path: info.outputPath("design-system-light.png"),
    fullPage: true,
  });
  await page.getByRole("switch", { name: "Dark theme", exact: true }).check();
  await page.screenshot({
    path: info.outputPath("design-system-dark.png"),
    fullPage: true,
  });
  expect(errors).toEqual([]);
});

test("design token ESLint rules reject local visual overrides", async () => {
  const linter = new ESLint();
  for (const source of [
    '<div style={{color:"red"}} />',
    '<div className="bg-blue-500" />',
    '<div className="w-[137px]" />',
    '<div className="dark:bg-primary" />',
    '<div className="text-[#123456]" />',
    '<div className="duration-200" />',
    '<div className="z-10" />',
  ]) {
    const [result] = await linter.lintText(source, {
      filePath: "src/design-lint-fixture.tsx",
    });
    expect(result.errorCount, source).toBeGreaterThan(0);
  }
  const [valid] = await linter.lintText(
    '<div className="bg-primary text-primary-foreground rounded-md p-4" />',
    { filePath: "src/design-lint-fixture.tsx" },
  );
  expect(valid.errorCount).toBe(0);
});

test("CSS token enforcement rejects geometry and typography leaks including mixed token values", () => {
  const declared = new Set([
    "--border",
    "--space-section",
    "--type-label",
    "--line-height-body",
  ]);
  for (const rule of [
    "gap: 19px",
    "border: 1px solid var(--border)",
    "padding: calc(var(--space-section) + 2rem)",
    "font-size: .875rem",
    "line-height: 1.6",
    "font-weight: 550",
    "z-index: 80",
    "--local-gap: 12px",
    "gap: var(--undefined-spacing, 1.25rem)",
    "color: #123456",
  ])
    expect(
      auditStylesheet(`.fixture { ${rule}; }`, "fixture.css", declared),
      rule,
    ).not.toEqual([]);
  expect(
    auditStylesheet(
      `
    @media (max-width: 760px) {
      .fixture {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        width: 100%;
        margin: 0 auto;
        gap: var(--space-section);
        font-size: var(--type-label);
        line-height: var(--line-height-body);
      }
    }
  `,
      "fixture.css",
      declared,
    ),
  ).toEqual([]);
});
