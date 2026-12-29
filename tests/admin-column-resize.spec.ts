// Admin DataTable: the first column takes the spare width (never under its
// minimum), the others are fixed and can be resized by drag or keyboard; the
// widths are kept per page and table in this browser and "Reset columns"
// clears them.
import { testOrigin, testDatabasePort } from "./qa-env";
import { test, expect, type BrowserContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
const origin = testOrigin;
test.use({ actionTimeout: 15000, navigationTimeout: 30000 });
const db = new Pool({
  host: "127.0.0.1",
  port: testDatabasePort,
  user: "postgres",
  database: "postgres",
  password: process.env.DIRECTAPPLY_TEST_DB_PASSWORD,
});
test.skip(({ isMobile }) => isMobile, "Desktop column resizing");
test.beforeEach(async () => {
  await db.query('delete from directapply_auth."rateLimit"');
});
test.afterAll(async () => {
  await db.end();
});
async function login(context: BrowserContext) {
  const email = randomUUID() + "@example.test",
    password = randomUUID() + "Aa1!";
  const signup = await context.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: { email, password, name: "Column resize administrator" },
  });
  expect(signup.status()).toBe(200);
  const { user } = await signup.json();
  await db.query(
    'update directapply_auth."user" set "emailVerified"=true,role=$1 where id=$2',
    ["admin", user.id],
  );
  expect(
    (
      await context.request.post("/api/auth/sign-in/email", {
        headers: { origin },
        data: { email, password },
      })
    ).status(),
  ).toBe(200);
}
const width = (locator: import("@playwright/test").Locator) =>
  locator.evaluate((element) =>
    Math.round(element.getBoundingClientRect().width),
  );

test("DataTable: auto first column with a minimum, fixed other columns, drag and keyboard resize kept after reload", async ({
  page,
  context,
}) => {
  await login(context);
  await page.setViewportSize({ width: 1536, height: 1000 });
  await page.goto("/admin/audit-logs");
  const table = page.locator(".adm-main table[data-datatable]").first();
  await expect(table.locator("tbody tr").first()).toBeVisible();
  const heads = table.locator("thead th");
  const count = await heads.count();
  expect(count).toBeGreaterThan(2);
  // Fixed layout from a colgroup; the first column takes the spare width.
  await expect(table).toHaveCSS("table-layout", "fixed");
  const first = await width(heads.nth(0));
  expect(first).toBeGreaterThanOrEqual(240);
  for (let index = 1; index < count; index++)
    expect(first).toBeGreaterThanOrEqual(await width(heads.nth(index)));
  await expect(heads.nth(count - 1)).toHaveCSS("text-align", "right");

  // Handles on the fixed columns only: not the auto column, not the last.
  const handles = table.locator('[data-slot="table-column-resize"]');
  await expect(handles).toHaveCount(count - 2);
  await expect(
    heads.nth(0).locator('[data-slot="table-column-resize"]'),
  ).toHaveCount(0);
  await expect(handles.first()).toHaveAttribute("role", "separator");

  // Drag the second column 120 px wider; the first column gives up the room.
  const second = heads.nth(1);
  const handle = second.locator('[data-slot="table-column-resize"]');
  const before = await width(second);
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2, {
    steps: 4,
  });
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2, {
    steps: 4,
  });
  await page.mouse.up();
  const dragged = await width(second);
  expect(dragged).toBeGreaterThan(before + 100);
  await expect(
    page.getByRole("button", { name: "Reset columns" }),
  ).toBeVisible();

  // Keyboard: Right arrow makes it 16 px wider.
  await handle.focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => width(second)).toBe(dragged + 16);

  // The width is kept in this browser after a reload.
  const saved = await page.evaluate(() =>
    Object.keys(localStorage).filter((key) =>
      key.startsWith("directapply.admin.columns.v2:/admin/audit-logs:"),
    ),
  );
  expect(saved).toHaveLength(1);
  await page.reload();
  await expect(table.locator("tbody tr").first()).toBeVisible();
  await expect.poll(() => width(heads.nth(1))).toBe(dragged + 16);

  // However narrow, values end in "…" inside their cell; nothing spills.
  const small = (await handle.boundingBox())!;
  await page.mouse.move(small.x + small.width / 2, small.y + small.height / 2);
  await page.mouse.down();
  await page.mouse.move(small.x - 600, small.y + small.height / 2, {
    steps: 6,
  });
  await page.mouse.up();
  expect(await width(second)).toBeGreaterThanOrEqual(56);
  const spills = await table.evaluate(
    (element) =>
      [...element.querySelectorAll("tbody td")].filter((cell) => {
        const box = cell.getBoundingClientRect();
        return [...cell.querySelectorAll("*")].some((child) => {
          const r = child.getBoundingClientRect();
          return r.width > 0 && r.right > box.right + 1;
        });
      }).length,
  );
  expect(spills).toBe(0);
  // The first column keeps its minimum.
  expect(await width(heads.nth(0))).toBeGreaterThanOrEqual(240);

  // Double-click restores the default width; Reset columns clears them all.
  await handle.dblclick();
  await expect.poll(() => width(second)).toBe(before);
  await handles.nth(1).focus();
  await page.keyboard.press("ArrowRight");
  await page.getByRole("button", { name: "Reset columns" }).click();
  await expect(page.getByRole("button", { name: "Reset columns" })).toHaveCount(
    0,
  );
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter((key) =>
        key.startsWith("directapply.admin.columns"),
      ),
    ),
  ).toHaveLength(0);
});

test("every admin table is a DataTable", async ({ page, context }) => {
  await login(context);
  await page.setViewportSize({ width: 1536, height: 1000 });
  let checked = 0;
  for (const path of [
    "/admin/companies",
    "/admin/jobs",
    "/admin/integrations",
    "/admin/users",
    "/admin/audit-logs",
  ]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    // The test database may have no rows here; then the page shows an empty state.
    if (!(await page.locator(".adm-main table").count())) continue;
    checked++;
    expect(
      await page.locator(".adm-main table:not([data-datatable])").count(),
    ).toBe(0);
    // Long single words never break one letter per line.
    const letterColumns = await page
      .locator(".adm-main table[data-datatable] td")
      .evaluateAll(
        (cells) =>
          cells.filter(
            (cell) =>
              cell.getBoundingClientRect().width < 40 &&
              (cell.textContent ?? "").trim().length > 3,
          ).length,
      );
    expect(letterColumns).toBe(0);
  }
  expect(checked).toBeGreaterThan(0);
});

test("last column: buttons flush with the table's right edge, even with widths saved by the old resize code", async ({
  page,
  context,
}) => {
  await login(context);
  // A width saved by the earlier resize code (keyed by column position).
  await context.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    for (const path of [
      "/admin/jobs",
      "/admin/companies",
      "/admin/audit-logs",
      "/admin/users",
    ])
      localStorage.setItem(
        "directapply.admin.columns:" +
          path +
          ":Job / company|Locations|Source|Visibility|Data quality|Actions",
        JSON.stringify({ "4": 600, "5": 400 }),
      );
  });
  let checked = 0;
  for (const width of [1536, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const path of [
      "/admin/jobs",
      "/admin/companies",
      "/admin/integrations",
      "/admin/users",
      "/admin/audit-logs",
    ]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      for (const table of await page
        .locator(".adm-main table[data-datatable]")
        .all()) {
        const result = await table.evaluate((element) => {
          const row = (element as HTMLTableElement).tBodies[0]?.rows[0];
          const cell = row?.cells[row.cells.length - 1];
          const buttons = cell?.querySelectorAll("button, a");
          if (!cell || !buttons?.length) return null;
          const last = buttons[buttons.length - 1].getBoundingClientRect();
          const box = cell.getBoundingClientRect();
          const padding = parseFloat(getComputedStyle(cell).paddingRight);
          const head = element.querySelector("thead th:last-child")!;
          return {
            gap: Math.round(box.right - padding - last.right),
            tableEdge: Math.round(
              element.getBoundingClientRect().right - box.right,
            ),
            headAlign: getComputedStyle(head).textAlign,
          };
        });
        if (!result) continue;
        checked++;
        expect(Math.abs(result.gap), path + " at " + width).toBeLessThanOrEqual(
          2,
        );
        expect(Math.abs(result.tableEdge)).toBeLessThanOrEqual(2);
        expect(result.headAlign).toBe("right");
      }
    }
  }
  expect(checked).toBeGreaterThan(0);
  // The old saved widths are gone.
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter((key) =>
        key.startsWith("directapply.admin.columns:"),
      ),
    ),
  ).toHaveLength(0);
});
