import { testOrigin, testDatabasePort } from "./qa-env";
import { selectOption } from "./helpers/select";
import { test, expect, type BrowserContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { adminPages } from "../src/admin/navigation";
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
test.skip(({ isMobile }) => isMobile, "Desktop administration acceptance");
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
    data: { email, password, name: "Desktop QA administrator" },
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
async function company(
  context: BrowserContext,
  name: string,
  status = "active",
) {
  const response = await context.request.post("/api/admin/companies", {
    headers: { origin },
    data: {
      name,
      website_url: "https://" + randomUUID() + ".example.test",
      industry: "Technology",
      headquarters_country: "India",
      status,
    },
  });
  expect(response.status()).toBe(201);
  return response.json();
}
test("desktop company filters stage changes, preserve URL navigation and return keyboard focus", async ({
  page,
  context,
}) => {
  await login(context);
  const prefix = "Drawer " + randomUUID().slice(0, 8);
  const first = await company(context, prefix + " Active"),
    second = await company(context, prefix + " Inactive", "inactive");
  await page.goto("/admin/companies?q=" + encodeURIComponent(prefix));
  const trigger = page.getByRole("button", { name: /^Filters/ });
  await expect(
    page.getByRole("region", { name: "Selected company actions" }),
  ).toHaveCount(0);
  await trigger.click();
  let dialog = page.getByRole("dialog", { name: "Filter companies" });
  await selectOption(dialog.getByLabel("Status", { exact: true }), "inactive");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(page).not.toHaveURL(/status=/);
  await trigger.click();
  dialog = page.getByRole("dialog", { name: "Filter companies" });
  await expect(dialog.getByLabel("Status", { exact: true })).toHaveAttribute(
    "data-value",
    "",
  );
  await selectOption(dialog.getByLabel("Status", { exact: true }), "active");
  await dialog
    .getByRole("button", { name: "Apply filters", exact: true })
    .click();
  await expect(page).toHaveURL(/status=active/);
  await expect(trigger).toBeFocused();
  await expect(
    page.getByRole("link", { name: first.name, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: second.name, exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Remove Status filter", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Remove Status filter", exact: true }),
  ).toBeVisible();
  await trigger.click();
  dialog = page.getByRole("dialog", { name: "Filter companies" });
  await dialog.getByRole("button", { name: "Clear all", exact: true }).click();
  await expect(dialog.getByLabel("Status", { exact: true })).toHaveAttribute(
    "data-value",
    "",
  );
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/status=active/);
  await page
    .getByRole("button", { name: "Remove Status filter", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: second.name, exact: true }),
  ).toBeVisible();
  await page.goBack();
  await expect(
    page.getByRole("button", { name: "Remove Status filter", exact: true }),
  ).toBeVisible();
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(
      await page
        .locator(".cmp-table")
        .evaluate((e) => e.getBoundingClientRect().top),
    ).toBeLessThan(650);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});
test("desktop bulk actions scope requests, show scheduling presets and confirm large selections", async ({
  page,
  context,
}) => {
  await login(context);
  const prefix = "Bulk " + randomUUID().slice(0, 8),
    companies = [];
  for (let n = 0; n < 11; n++)
    companies.push(await company(context, prefix + " " + n));
  const boardResponse = await context.request.post("/api/admin/boards", {
    headers: { origin },
    data: {
      company_id: companies[0].id,
      board_name: "Desktop QA board",
      provider: "greenhouse",
      board_identifier: "preview-desktop-" + randomUUID(),
      api_region: "global",
      board_url: "",
      is_enabled: true,
    },
  });
  expect(boardResponse.status()).toBe(201);
  await page.goto("/admin/companies?q=" + encodeURIComponent(prefix));
  const checkboxes = page.getByRole("checkbox", { name: /^Select company / });
  await expect(checkboxes).toHaveCount(11);
  await page
    .getByRole("checkbox", {
      name: "Select company " + companies[0].name,
      exact: true,
    })
    .check();
  const bar = page.getByRole("region", { name: "Selected company actions" });
  await bar.getByLabel("Bulk company action").click();
  await expect(
    page.getByRole("option", { name: /synchronization|Sync Now/ }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(checkboxes).toHaveCount(11);
  await expect(checkboxes.first()).toBeVisible();
  let dialog;
  for (const checkbox of await checkboxes.all())
    if (!(await checkbox.isChecked())) await checkbox.check();
  await expect(bar).toContainText("11 companies selected");
  await selectOption(bar.getByLabel("Bulk company action"), "activate");
  await bar.getByRole("button", { name: "Review action", exact: true }).click();
  dialog = page.getByRole("dialog", { name: "Activate companies" });
  const confirm = dialog.getByRole("checkbox", {
    name: "I confirm this action affects 11 companies.",
  });
  await expect(confirm).toBeVisible();
  await expect(dialog.getByLabel("Sync frequency")).toHaveCount(0);
  let sent = false;
  const watch = (r: any) => {
    if (r.url().endsWith("/api/admin/companies/bulk") && r.method() === "POST")
      sent = true;
  };
  page.on("request", watch);
  await dialog.getByRole("button", { name: "Apply company action" }).click();
  expect(
    await dialog
      .locator("form")
      .evaluate((form) => !(form as HTMLFormElement).checkValidity()),
  ).toBe(true);
  await expect(confirm).toHaveAttribute("aria-required", "true");
  expect(sent).toBe(false);
  await confirm.check();
  await dialog.getByRole("button", { name: "Apply company action" }).click();
  await expect(
    page.getByRole("status", { name: "Bulk company results" }),
  ).toContainText("11 completed");
  page.off("request", watch);
  await bar
    .getByRole("button", { name: "Clear selection", exact: true })
    .click();
  await expect(bar).toHaveCount(0);
});
test("desktop job drawer combines source and advanced filters while keeping company context", async ({
  page,
  context,
}) => {
  await login(context);
  const record = await company(context, "Job drawer " + randomUUID());
  for (const title of ["Drawer Software Engineer", "Drawer Product Designer"]) {
    const response = await context.request.post("/api/admin/jobs", {
      headers: { origin },
      data: {
        company_id: record.id,
        input: {
          title,
          description_html: "<p>Build reliable products.</p>",
          location_raw: "London, UK",
          apply_url: "https://jobs.example.test/" + randomUUID(),
        },
        selections: {},
        visibility_status: "draft",
        internal_notes: "",
      },
    });
    expect(response.status()).toBe(201);
  }
  await page.goto("/admin/jobs?company_id=" + record.id);
  const trigger = page.getByRole("button", { name: /^Filters/ });
  await trigger.click();
  let dialog = page.getByRole("dialog", { name: "Filter jobs" });
  await expect(dialog.getByLabel("Company", { exact: true })).toHaveAttribute(
    "data-value",
    record.id,
  );
  await selectOption(dialog.getByLabel("Provider", { exact: true }), "manual");
  await selectOption(dialog.getByLabel("Visibility", { exact: true }), "draft");
  await dialog.getByLabel("Country code", { exact: true }).fill("GB");
  await dialog
    .getByRole("button", { name: "Apply filters", exact: true })
    .click();
  await expect(trigger).toBeFocused();
  await expect(page).toHaveURL(/provider=manual/);
  await expect(
    page.getByRole("link", { name: "Drawer Software Engineer", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Remove Country code filter",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Remove Visibility filter", exact: true })
    .click();
  await expect(page).not.toHaveURL(/visibility_status=/);
  await trigger.click();
  dialog = page.getByRole("dialog", { name: "Filter jobs" });
  await dialog.getByRole("button", { name: "Clear all", exact: true }).click();
  await dialog
    .getByRole("button", { name: "Apply filters", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Remove Provider filter", exact: true }),
  ).toHaveCount(0);
  await page.goto("/admin/companies/" + record.id + "?tab=jobs");
  await trigger.click();
  dialog = page.getByRole("dialog", { name: "Filter jobs" });
  await expect(dialog.getByLabel("Company", { exact: true })).toHaveCount(0);
  await selectOption(dialog.getByLabel("Provider", { exact: true }), "manual");
  await dialog
    .getByRole("button", { name: "Apply filters", exact: true })
    .click();
  await expect(page).toHaveURL(/tab=jobs/);
  await expect(page).not.toHaveURL(/company_id=/);
  await expect(
    page.getByRole("link", { name: "Drawer Software Engineer", exact: true }),
  ).toBeVisible();
});

test("desktop shadcn dropdowns support keyboard selection, empty choices and focus return inside a filter sheet", async ({
  page,
  context,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await login(context);
  const prefix = "Select QA " + randomUUID().slice(0, 8);
  await company(context, prefix);
  await page.goto("/admin/companies?q=" + encodeURIComponent(prefix));
  await page.getByRole("button", { name: /^Filters/ }).click();
  const sheet = page.getByRole("dialog", { name: "Filter companies" });
  const status = sheet.getByRole("combobox", { name: "Status", exact: true });
  await expect(status).toHaveAttribute("data-slot", "select-trigger");
  await status.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.keyboard.press("End");
  await expect(
    page.getByRole("option", { name: "Inactive", exact: true }),
  ).toBeFocused();
  await page.screenshot({
    path: "qa/evidence/shadcn-ui/filter-dropdown.jpg",
    animations: "disabled",
  });
  await page.keyboard.press("Enter");
  await expect(status).toHaveText("Inactive");
  await expect(status).toBeFocused();
  expect(
    await sheet
      .locator("form")
      .evaluate((form) => new FormData(form as HTMLFormElement).get("status")),
  ).toBe("inactive");
  await status.click();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeVisible();
  await expect(status).toBeFocused();
  await status.click();
  await page.keyboard.press("Home");
  await expect(
    page.getByRole("option", { name: "All statuses", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  expect(
    await sheet
      .locator("form")
      .evaluate((form) => new FormData(form as HTMLFormElement).get("status")),
  ).toBe("");
  await selectOption(
    sheet.getByRole("combobox", { name: "Industry", exact: true }),
    "Technology",
  );
  await selectOption(
    sheet.getByRole("combobox", { name: "Country", exact: true }),
    "India",
  );
  await sheet
    .getByRole("button", { name: "Apply filters", exact: true })
    .click();
  await expect(page).toHaveURL(/industry=Technology/);
  await expect(page).toHaveURL(/country=India/);
  await expect(page).not.toHaveURL(/status=/);
  await expect(page.locator("select:visible, datalist")).toHaveCount(0);
});

test("Satoshi loads from the Fontshare CDN and is used by public, admin, code and portaled dropdown content", async ({
  page,
  context,
}) => {
  await login(context);
  await page.goto("/");
  await expect(
    page.locator('link[rel="stylesheet"][href^="https://api.fontshare.com/"]'),
  ).toHaveAttribute(
    "href",
    "https://api.fontshare.com/v2/css?f[]=satoshi@1,2&display=swap",
  );
  await expect(
    page.locator('link[href^="https://fonts.googleapis.com"]'),
  ).toHaveCount(0);
  await page.evaluate(async () => {
    await document.fonts.load('400 16px "Satoshi"');
  });
  expect(
    await page.evaluate(() =>
      [...document.fonts].some(
        (font) =>
          font.family.replaceAll('"', "").startsWith("Satoshi") &&
          font.status === "loaded",
      ),
    ),
  ).toBe(true);
  const satoshi = /^"?Satoshi"?,/;
  expect(
    await page
      .locator("body")
      .evaluate((element) => getComputedStyle(element).fontFamily),
  ).toMatch(satoshi);
  await expect(page.locator("h1")).toHaveCSS("font-family", satoshi);
  await page.goto("/admin/companies");
  await page.getByRole("button", { name: /^Filters/ }).click();
  const dialog = page.getByRole("dialog", { name: "Filter companies" });
  const status = dialog.getByRole("combobox", { name: "Status", exact: true });
  await expect(status).toHaveCSS("font-family", satoshi);
  await status.click();
  await expect(page.getByRole("listbox")).toHaveCSS("font-family", satoshi);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
});

test("sidebar animation keeps the logo and every navigation icon stationary", async ({
  page,
  context,
}) => {
  await login(context);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/admin/dashboard");
  const toggle = page.getByRole("button", {
    name: "Collapse sidebar",
    exact: true,
  });
  await expect(toggle).toBeVisible();
  const positions = () =>
    page
      .locator(".adm-sidebar .adm-brand-icon, .adm-sidebar .adm-nav-link > svg")
      .evaluateAll((elements) =>
        elements.map((e) => {
          const r = e.getBoundingClientRect();
          return { x: r.x, y: r.y };
        }),
      );
  const before = await positions();
  const samples = page.evaluate(async () => {
    const frames: { x: number; y: number }[][] = [];
    const widths: number[] = [];
    const start = performance.now();
    while (performance.now() - start < 700) {
      frames.push(
        [
          ...document.querySelectorAll(
            ".adm-sidebar .adm-brand-icon, .adm-sidebar .adm-nav-link > svg",
          ),
        ].map((e) => {
          const r = e.getBoundingClientRect();
          return { x: r.x, y: r.y };
        }),
      );
      widths.push(
        document.querySelector(".adm-sidebar")!.getBoundingClientRect().width,
      );
      await new Promise(requestAnimationFrame);
    }
    return { frames, widths };
  });
  await toggle.click();
  const result = await samples;
  expect(result.widths.some((width) => width > 73 && width < 247)).toBe(true);
  for (const frame of result.frames)
    for (const [i, point] of frame.entries()) {
      expect(Math.abs(point.x - before[i].x)).toBeLessThan(0.1);
      expect(Math.abs(point.y - before[i].y)).toBeLessThan(0.1);
    }
  await page
    .getByRole("button", { name: "Expand sidebar", exact: true })
    .click();
  await expect(page.locator(".adm-sidebar")).toHaveCSS("width", "248px");
  expect(await positions()).toEqual(before);
});

test("desktop collapsed sidebar retains styled active links, centered targets and accessible tooltips", async ({
  page,
  context,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await login(context);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/admin/dashboard");
  const sidebar = page.getByRole("complementary", {
    name: "Administration sidebar",
  });
  const toggle = page.getByRole("button", {
    name: "Collapse sidebar",
    exact: true,
  });
  await expect(toggle).toHaveAttribute("aria-controls", "admin-sidebar");
  await page.screenshot({
    path: "qa/evidence/shadcn-ui/sidebar-expanded.jpg",
    animations: "disabled",
  });
  await toggle.click();
  await expect(sidebar).toHaveCSS("width", "72px");
  await page.screenshot({
    path: "qa/evidence/shadcn-ui/sidebar-collapsed.jpg",
    animations: "disabled",
  });
  const nav = page.getByRole("navigation", {
      name: "Admin navigation",
      exact: true,
    }),
    links = nav.getByRole("link");
  await expect(links).toHaveCount(adminPages.length);
  for (const link of await links.all()) {
    await expect(link).toHaveClass(/adm-nav-link/);
    const box = await link.boundingBox(),
      rail = await sidebar.boundingBox();
    expect(box!.height).toBe(44);
    expect(box!.width).toBe(44);
    expect(
      Math.abs(box!.x + box!.width / 2 - (rail!.x + rail!.width / 2)),
    ).toBeLessThan(1);
  }
  const active = nav.getByRole("link", { name: "Dashboard", exact: true });
  await expect(active).toHaveAttribute("aria-current", "page");
  expect(
    await active.evaluate((e) => getComputedStyle(e).backgroundColor),
  ).not.toBe("rgba(0, 0, 0, 0)");
  const companies = nav.getByRole("link", { name: "Companies", exact: true });
  await active.focus();
  await page.keyboard.press("Tab");
  await expect(companies).toBeFocused();
  await expect(
    page.locator('[data-slot="tooltip-content"]:visible'),
  ).toHaveText("Companies");
  await page.keyboard.press("Escape");
  await companies.click();
  await expect(
    page.getByRole("heading", { name: "Companies", exact: true }),
  ).toBeVisible();
  await expect(companies).toHaveAttribute("aria-current", "page");
  await expect(active).not.toHaveAttribute("aria-current", "page");
  await page.reload();
  await expect(sidebar).toHaveCSS("width", "72px");
  await page.setViewportSize({ width: 1280, height: 700 });
  const settings = nav.getByRole("link", { name: "Settings", exact: true });
  await settings.focus();
  await expect(settings).toBeInViewport();
  await page.keyboard.press("Escape");
  const account = page.getByRole("button", {
    name: "Open sidebar account menu",
    exact: true,
  });
  await expect(account).toBeInViewport();
  await account.focus();
  await page.keyboard.press("ArrowDown");
  await expect(
    page.getByRole("menuitem", { name: "Account settings", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(account).toBeFocused();
  await page
    .getByRole("button", { name: "Expand sidebar", exact: true })
    .click();
  await expect(sidebar).toHaveCSS("width", "248px");
  await expect(companies.locator(".adm-nav-label")).toBeVisible();
  const workspace = await page.locator(".adm-workspace").boundingBox(),
    rail = await sidebar.boundingBox();
  expect(workspace!.x).toBe(rail!.x + rail!.width);
});

test("desktop admin tables keep key columns, one action column and readable details", async ({
  page,
  context,
}) => {
  await login(context);
  const record = await company(context, "Layout audit company");
  const create = await context.request.post("/api/admin/jobs", {
    headers: { origin },
    data: {
      company_id: record.id,
      input: {
        title: "Layout audit Software Engineer",
        description_html: "<p>Build reliable products.</p>",
        location_raw: "London, UK",
        apply_url: "https://jobs.example.test/" + randomUUID(),
      },
      selections: {},
      visibility_status: "draft",
      internal_notes: "",
    },
  });
  expect(create.status()).toBe(201);
  const board = await context.request.post("/api/admin/boards", {
    headers: { origin },
    data: {
      company_id: record.id,
      board_name: "Engineering careers",
      provider: "greenhouse",
      board_identifier: "layout-audit",
      api_region: "global",
      board_url: "",
      is_enabled: true,
    },
  });
  expect(board.status()).toBe(201);
  const screens = [
    ["dashboard", "/admin/dashboard"],
    ["companies", "/admin/companies?q=Layout+audit+company"],
    ["jobs", "/admin/jobs?company_id=" + record.id],
    ["integrations", "/admin/integrations"],
    ["synchronization", "/admin/sync"],
    ["sync-workers", "/admin/sync?tab=Workers"],
    ["normalization", "/admin/normalization"],
    ["taxonomy", "/admin/normalization?tab=taxonomy"],
    ["rules", "/admin/normalization?tab=rules"],
    ["location-rules", "/admin/normalization?tab=location"],
    ["employment-rules", "/admin/normalization?tab=employment"],
    ["playground", "/admin/normalization?tab=playground"],
    ["unclassified", "/admin/normalization?tab=review"],
    ["users", "/admin/users"],
    ["monitoring", "/admin/monitoring"],
    ["providers", "/admin/monitoring?tab=Providers"],
    ["queue", "/admin/monitoring?tab=Queue"],
    ["freshness", "/admin/monitoring?tab=Freshness"],
    ["audit", "/admin/audit-logs"],
    ["settings", "/admin/settings"],
    ["imports", "/admin/companies/import/history"],
    ["duplicates", "/admin/jobs/duplicates"],
    ["company-details", "/admin/companies/" + record.id],
    ["company-ats", "/admin/companies/" + record.id + "?tab=ats"],
    ["company-sync", "/admin/companies/" + record.id + "?tab=sync"],
    ["company-form", "/admin/companies/" + record.id + "/edit"],
    ["job-form", "/admin/jobs/new?company_id=" + record.id],
  ];
  for (const [name, url] of screens) {
    await page.goto(url);
    await expect(page.locator(".adm-main h1")).toBeVisible();
    await expect(page.getByText("Loading…", { exact: true })).toHaveCount(0);
    for (const width of [1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 1000 });
      await expect
        .poll(
          () =>
            page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          { message: name + " fits desktop width " + width },
        )
        .toBe(true);
      for (const section of await page
        .locator('.adm-stats-grid + [data-slot="card"]')
        .all()) {
        const gap = await section.evaluate(
          (element) =>
            element.getBoundingClientRect().top -
            element.previousElementSibling!.getBoundingClientRect().bottom,
        );
        expect(
          gap,
          "Summary cards and following card have 24px separation",
        ).toBeGreaterThanOrEqual(23);
      }
      const collisions = await page.locator(".adm-main").evaluate((root) => {
        const problems: string[] = [];
        for (const parent of root.querySelectorAll(
          '.cmp-filters,.norm-form,.norm-filters,.cmp-form-grid,.job-field-grid,[data-slot="tabs-list"]',
        )) {
          const elements = [...parent.children]
            .filter((e) =>
              e.matches('label,.cmp-field,[data-slot="tabs-trigger"]'),
            )
            .map((e) => ({ e, r: e.getBoundingClientRect() }))
            .filter(({ r }) => r.width > 0 && r.height > 0);
          for (let i = 0; i < elements.length; i++)
            for (let j = i + 1; j < elements.length; j++) {
              const a = elements[i],
                b = elements[j];
              if (
                Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) >
                  1 &&
                Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) >
                  1
              )
                problems.push(
                  (a.e.textContent ?? "").slice(0, 45) +
                    " overlaps " +
                    (b.e.textContent ?? "").slice(0, 45),
                );
            }
        }
        return problems;
      });
      expect(
        collisions,
        name + " fields and tabs do not overlap at " + width,
      ).toEqual([]);
      if (name === "dashboard") {
        const cards = await page
          .locator(".adm-dashboard-workgrid > .adm-section")
          .all();
        for (let i = 0; i < cards.length; i += 2) {
          const left = (await cards[i].boundingBox())!,
            right = (await cards[i + 1].boundingBox())!;
          expect(
            Math.abs(left.height - right.height),
            "Dashboard paired cards have equal height",
          ).toBeLessThan(2);
          expect(
            Math.abs(left.width - right.width),
            "Dashboard paired cards have equal width",
          ).toBeLessThan(2);
        }
        await page.mouse.move(0, 0);
        await page
          .getByRole("link", { name: "Manage jobs", exact: true })
          .focus();
        await page
          .getByRole("button", { name: "About Synchronization", exact: true })
          .focus();
        const syncTip = page
          .locator('[data-slot="tooltip-content"]')
          .filter({ hasText: /Company schedules fetch/ });
        await expect(syncTip).toBeVisible();
        await expect(syncTip).toHaveCSS("font-size", "12px");
        await expect(syncTip).toHaveCSS(
          "background-color",
          "rgb(255, 255, 255)",
        );
        if (width === 1440)
          await page.screenshot({
            path: "qa/evidence/admin-ux/base-ui-tooltip.png",
          });
        await page.keyboard.press("Escape");
        await expect(syncTip).toBeHidden();
        await page
          .getByRole("button", { name: "About Stored jobs", exact: true })
          .focus();
        const metricTip = page
          .locator('[data-slot="tooltip-content"]')
          .filter({ hasText: /drafts/ });
        await expect(metricTip).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(metricTip).toBeHidden();
      }
      for (const form of await page.locator(".norm-form").all()) {
        expect(
          (await form.boundingBox())!.height,
          "Normalization forms remain compact",
        ).toBeLessThan(1400);
      }
      for (const tabs of await page
        .locator(".norm-tabs,.cmp-tabs,.job-detail-tabs")
        .all()) {
        expect(
          await tabs.evaluate((e) => e.scrollWidth <= e.clientWidth),
          "Normalization navigation is fully visible",
        ).toBe(true);
      }
      for (const table of await page.locator(".adm-main table").all()) {
        const headers = table.locator("thead tr").first().locator("th");
        expect(
          await headers.count(),
          name + " table columns",
        ).toBeLessThanOrEqual(6);
      }
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.screenshot({
      path: "qa/evidence/admin-ux/" + name + ".png",
      fullPage: true,
    });
  }
  await page.goto("/admin/monitoring?tab=Providers");
  const details = page.getByRole("button", { name: /^Details\s*:/ }).first();
  await expect(details).toBeVisible();
  await details.click();
  await expect(page.getByRole("dialog")).toContainText(
    "Complete record information.",
  );
  await page.getByRole("dialog").evaluate(async (el) => {
    await Promise.all(
      el.getAnimations().map((animation) => animation.finished),
    );
  });
  await page.screenshot({ path: "qa/evidence/admin-ux/provider-details.png" });
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close", exact: true })
    .click();
  await expect(details).toBeFocused();
  await details.click();
  await page.keyboard.press("Escape");
  await expect(details).toBeFocused();
  await page.goto("/admin/jobs?company_id=" + record.id);
  await page.getByRole("link", { name: "Details", exact: true }).click();
  await expect(page.locator(".adm-main h1")).toContainText("Software Engineer");
  await expect(
    page.getByRole("tab", { name: "Activity History", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "qa/evidence/admin-ux/job-details.png",
    fullPage: true,
  });
});
