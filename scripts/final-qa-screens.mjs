import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch(),
  checks = [];
for (const clean of [false, true]) {
  const env = JSON.parse(
    await readFile(
      ".local-checks/final-admin/" +
        (clean ? "clean-environment" : "environment") +
        ".json",
      "utf8",
    ),
  );
  const credentials = JSON.parse(
    await readFile(join(env.root, "qa-credentials.json"), "utf8"),
  );
  const context = await browser.newContext({
    baseURL: env.base_url,
    viewport: { width: 1280, height: 900 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  try {
    await page.goto("/admin/login");
    await page
      .getByLabel("Email address", { exact: true })
      .fill(credentials.email);
    await page
      .getByLabel("Password", { exact: true })
      .fill(credentials.password);
    await page
      .getByRole("button", { name: "Sign in to admin", exact: true })
      .click();
    await page.waitForURL(/\/admin\/dashboard$/);
    if (clean) {
      const results = JSON.parse(
        await readFile("qa/evidence/final-admin/clean-csv.json", "utf8"),
      );
      for (const [index, run] of results.runs.entries()) {
        await page.goto("/admin/companies/import/" + run.batch.id);
        await expect(page.getByText(/Import status: completed/)).toBeVisible();
        await page.screenshot({
          path: "qa/evidence/final-admin/FQA-CSV-CLEAN-" + index + ".png",
          fullPage: true,
        });
        checks.push({
          view: "Completed clean CSV " + (index + 1),
          status: "Passed",
        });
      }
    } else {
      await page.goto("/admin/companies");
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(
        page.getByRole("link", { name: "Cloudflare", exact: true }),
      ).toBeVisible();
      const company = page
        .locator(".cmp-company-link strong")
        .filter({ hasText: "Cloudflare" });
      const geometry = await company.evaluate((el) => ({
        height: el.getBoundingClientRect().height,
        lineHeight: parseFloat(getComputedStyle(el).lineHeight),
      }));
      assert(
        geometry.height <= 2 * geometry.lineHeight,
        "Company name remains readable within two lines",
      );
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.screenshot({
        path: "qa/evidence/final-admin/FQA-VIEW-390.png",
        fullPage: true,
      });
      checks.push({
        view: "Mobile company registry",
        status: "Passed",
        geometry,
      });
      await page.setViewportSize({ width: 1280, height: 900 });
      const scheduler = JSON.parse(
        await readFile(
          "qa/evidence/final-admin/automatic-scheduler.json",
          "utf8",
        ),
      );
      await page.goto("/admin/sync?tab=History&board_id=" + scheduler.board_id);
      await expect(
        page.getByRole("heading", {
          name: "Synchronization",
          exact: true,
          level: 1,
        }),
      ).toBeVisible();
      await expect(
        page.getByRole("cell", { name: "completed", exact: true }).first(),
      ).toBeVisible();
      await page.screenshot({
        path: "qa/evidence/final-admin/FQA-SCHEDULER.png",
        fullPage: true,
      });
      checks.push({ view: "Completed scheduler history", status: "Passed" });
    }
  } finally {
    await context.close();
  }
}
await browser.close();
await writeFile(
  "qa/evidence/final-admin/final-visual-checks.json",
  JSON.stringify(
    { status: "Passed", checked_at: new Date().toISOString(), checks },
    null,
    2,
  ),
);
console.log(JSON.stringify(checks));
