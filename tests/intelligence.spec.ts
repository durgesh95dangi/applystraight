import { testOrigin, testDatabasePort } from "./qa-env";
import { test, expect, type BrowserContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { createCompanyRepository } from "../server/companies/repository";
import { createJobManagement } from "../server/jobs/management";
const origin = testOrigin,
  base = "/api/admin/intelligence";
const options = {
  host: "127.0.0.1",
  port: testDatabasePort,
  user: "postgres",
  database: "postgres",
  password: process.env.DIRECTAPPLY_TEST_DB_PASSWORD,
};
const db = new Pool(options),
  runtime = new Pool({ ...options, options: "-c role=directapply_server" });
test.beforeEach(async () => {
  await db.query('delete from directapply_auth."rateLimit"');
});
test.afterAll(async () => {
  await runtime.end();
  await db.end();
});
async function account(context: BrowserContext, role = "admin") {
  const email = randomUUID() + "@example.test",
    password = randomUUID() + "Aa1!";
  const signup = await context.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: { name: "Intelligence QA", email, password },
  });
  expect(signup.status()).toBe(200);
  const { user } = await signup.json();
  await db.query(
    'update directapply_auth."user" set role=$2,"emailVerified"=true where id=$1',
    [user.id, role],
  );
  expect(
    (
      await context.request.post("/api/auth/sign-in/email", {
        headers: { origin },
        data: { email, password },
      })
    ).ok(),
  ).toBeTruthy();
  return user;
}
test("Intelligence authorization, origin and server validation", async ({
  context,
  browser,
}) => {
  for (const route of [
    "/configuration",
    "/overview",
    "/review",
    "/roles",
    "/export/skills",
  ])
    expect((await context.request.get(base + route)).status()).toBe(401);
  const customer = await browser.newContext();
  await account(customer, "user");
  expect(
    (await customer.request.get(origin + base + "/configuration")).status(),
  ).toBe(403);
  await customer.close();
  await account(context);
  expect(
    (
      await context.request.post(base + "/test", {
        headers: { origin: "https://evil.test" },
        data: { title: "UX Designer" },
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await context.request.post(base + "/test", {
        headers: { origin },
        data: { title: [], description: "Figma" },
      })
    ).status(),
  ).toBe(400);
  const config = await (
    await context.request.get(base + "/configuration")
  ).json();
  expect(
    (
      await context.request.post(base + "/roles", {
        headers: { origin },
        data: {
          name: "Mass assignment",
          slug: "mass-assignment",
          created_by: randomUUID(),
          expected_version: config.version,
        },
      })
    ).status(),
  ).toBe(400);
});
test("All nine Job Intelligence pages render with responsive layouts", async ({
  page,
  context,
}, testInfo) => {
  await account(context);
  for (const [route, title] of [
    ["", "How Job Intelligence works"],
    ["categories", "Categories"],
    ["families", "Role families"],
    ["roles", "Roles"],
    ["skills", "Skills"],
    ["rules", "Matching rules"],
    ["review", "Classification Review"],
    ["tester", "Classification Tester"],
    ["transfer", "Import and Export"],
  ]) {
    await page.goto("/admin/intelligence" + (route ? "/" + route : ""));
    await expect(
      page.getByRole("heading", { name: title, exact: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByText("Services are temporarily unavailable. Please try again."),
    ).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBeTruthy();
  }
  await page.goto("/admin/intelligence");
  // Coverage, settings and activity are folded under "Technical details".
  await page.getByRole("button", { name: "Technical details" }).click();
  await expect(
    page.getByRole("heading", { name: "Classification coverage", exact: true }),
  ).toBeVisible();
  const sidebar = page.locator(".adm-sidebar");
  await expect(sidebar.locator('a[href="/admin/intelligence"]')).toHaveCount(1);
  const more = page.getByRole("navigation", {
    name: "More Job Intelligence tools",
  });
  for (const [subLabel, kind] of [
    ["Roles", "tab"],
    ["Titles without a role", "tab"],
    ["Test a title", "tab"],
    ["Skills", "tab"],
    ["Jobs to check", "link"],
    ["Categories", "link"],
    ["Role families", "link"],
    ["Matching rules", "link"],
    ["Import and export", "link"],
  ] as const) {
    await expect(
      sidebar.getByRole("link", { name: subLabel, exact: true }),
    ).toHaveCount(0);
    if (kind === "tab")
      // .first(): the main tabs come before the role builder's library tabs.
      await page
        .getByRole("tab", { name: subLabel, exact: true })
        .first()
        .click();
    else await more.getByRole("link", { name: subLabel, exact: true }).click();
    await expect(page.getByRole("tabpanel")).toBeVisible();
    await expect(
      sidebar.locator('a[href="/admin/intelligence"]'),
    ).toHaveAttribute("aria-current", "page");
  }
  await page.getByRole("tab", { name: "Start here", exact: true }).click();
  await page.screenshot({
    path: `qa/step13-${testInfo.project.name}-overview.png`,
    fullPage: true,
  });
});
test("Production tester disambiguates digital and industrial products without persistence", async ({
  page,
  context,
}, testInfo) => {
  await account(context);
  const before = (await db.query("select count(*)::int n from public.jobs"))
    .rows[0].n;
  await page.goto("/admin/intelligence/tester");
  await page
    .getByLabel("Job title", { exact: true })
    .fill("Staff Product Designer");
  await page
    .getByLabel("Job description", { exact: true })
    .fill("Digital products, Figma, prototyping and design systems.");
  await page
    .getByRole("button", { name: "Test classification", exact: true })
    .click();
  await expect(
    page.getByText("Primary: Product Designer.", { exact: false }),
  ).toBeVisible();
  await expect(page.getByText("Included", { exact: true })).toBeVisible();
  await page.getByLabel("Job title", { exact: true }).fill("Product Designer");
  await page
    .getByLabel("Job description", { exact: true })
    .fill("Manufacturing with SolidWorks, CAD and mechanical engineering.");
  await page
    .getByRole("button", { name: "Test classification", exact: true })
    .click();
  // Industrial Designer is switched off by tech_only_roles_and_companies_v1,
  // so a manufacturing "Product Designer" now gets no role at all; it must
  // still never be called a (digital) Product Designer.
  await expect(
    page.getByText("Primary: None.", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByText("Excluded", { exact: true }).first(),
  ).toBeVisible();
  expect(
    (await db.query("select count(*)::int n from public.jobs")).rows[0].n,
  ).toBe(before);
  await page.screenshot({
    path: `qa/step13-${testInfo.project.name}-tester.png`,
    fullPage: true,
  });
});

test("Job Intelligence follows shared table, token, disclosure and settings rules", async ({
  page,
  context,
}, testInfo) => {
  await account(context);
  await page.goto("/admin/intelligence/roles?view=table");
  const table = page.getByRole("table").first();
  await expect(table.getByRole("columnheader")).toHaveCount(7);
  const row = table.locator("tbody tr").first();
  await expect(row.getByRole("button")).toHaveCount(1);
  const details = row.getByRole("button", { name: /^Details/ });
  await details.click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  for (const name of [
    "Family",
    "Alias Count",
    "Related Count",
    "Skill Count",
    "Updated At",
  ])
    await expect(sheet.locator("dt").filter({ hasText: name })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).not.toBeVisible();
  await expect(details).toBeFocused();
  await details.click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(sheet).not.toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save configuration", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();

  await page.goto("/admin/intelligence");
  await expect(page.locator(".adm-stat")).toHaveCount(4);
  expect(
    await page
      .locator(".adm-page-header")
      .evaluate((element) => element.getBoundingClientRect().height),
  ).toBeLessThan(120);
  await page.getByRole("button", { name: "Technical details" }).click();
  const operational = page.getByRole("button", {
    name: "Operational statistics",
    exact: true,
  });
  await expect(operational).toHaveAttribute("aria-expanded", "false");
  await operational.click();
  await expect(operational).toHaveAttribute("aria-expanded", "true");
  await expect(
    page.getByText("Standardized roles", { exact: true }),
  ).toBeVisible();
  if (testInfo.project.name === "desktop")
    expect(
      await page
        .locator(".ji-settings")
        .evaluate(
          (element) =>
            getComputedStyle(element).gridTemplateColumns.split(" ").length,
        ),
    ).toBe(3);
  else
    expect(
      await page
        .locator(".ji-settings")
        .evaluate(
          (element) =>
            getComputedStyle(element).gridTemplateColumns.split(" ").length,
        ),
    ).toBe(1);

  // Changing the central scale must propagate into composed feature layouts.
  await page.evaluate(() =>
    document.documentElement.style.setProperty("--space-unit", "5px"),
  );
  await expect(page.locator(".ji-workspace")).toHaveCSS("gap", "30px");
  await expect(page.locator(".ji-settings")).toHaveCSS("gap", "30px");
  await page.evaluate(() =>
    document.documentElement.style.removeProperty("--space-unit"),
  );
  const coverage = page.locator(".ji-coverage");
  const light = await coverage.evaluate(
    (element) => getComputedStyle(element).color,
  );
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await expect(coverage).not.toHaveCSS("color", light);
  await expect(coverage).toHaveCSS("font-family", /^"?Instrument Sans/);
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur();
    window.scrollTo({ top: 0, behavior: "instant" });
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBeTruthy();
  await page.screenshot({
    path: `qa/design-system-${testInfo.project.name}-intelligence-dark.png`,
    fullPage: true,
  });
});
test("Admin category creation and role detail tabs use existing controls", async ({
  page,
  context,
}) => {
  await account(context);
  const name = "QA Category " + randomUUID().slice(0, 6);
  await page.goto("/admin/intelligence/categories");
  await page
    .getByRole("button", { name: "Create record", exact: true })
    .click();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page
    .getByLabel("Slug", { exact: true })
    .fill(name.toLowerCase().replaceAll(" ", "-"));
  await page
    .getByRole("button", { name: "Save configuration", exact: true })
    .click();
  await expect(page.getByText(/^Configuration saved\./)).toBeVisible();
  await page.goto("/admin/intelligence/roles/ux-designer");
  for (const tab of [
    "Title Aliases",
    "Related Roles",
    "Skills",
    "Classification Rules",
    "Associated Jobs",
    "Activity History",
  ]) {
    await page.getByRole("tab", { name: tab, exact: true }).click();
    await expect(page.getByRole("tabpanel")).toBeVisible();
  }
  await page.getByRole("tab", { name: "General", exact: true }).click();
  await expect(page.getByLabel("Slug", { exact: true })).toHaveValue(
    "ux-designer",
  );
});
test("CSV preview and confirmation persist only valid records", async ({
  page,
  context,
}) => {
  await account(context);
  const id = "csv-" + randomUUID().slice(0, 8);
  await page.goto("/admin/intelligence/transfer");
  await page
    .getByLabel("CSV content", { exact: true })
    .fill(
      `id,name,slug,is_enabled\n${id},CSV QA,${id},true\nbad,Bad,bad,invalid\n`,
    );
  await page
    .getByRole("button", { name: "Validate and preview", exact: true })
    .click();
  await expect(
    page.getByText("1 creates · 0 updates · 1 errors"),
  ).toBeVisible();
  expect(
    (await db.query("select 1 from public.job_categories where id=$1", [id]))
      .rowCount,
  ).toBe(0);
  await page.getByRole("button", { name: "Import 1 valid rows" }).click();
  await expect(
    page.getByRole("heading", { name: "Import summary", exact: true }),
  ).toBeVisible();
  expect(
    (await db.query("select 1 from public.job_categories where id=$1", [id]))
      .rowCount,
  ).toBe(1);
});
test("Review correction preserves manual assignment through reprocessing", async ({
  page,
  context,
}) => {
  const actor = await account(context),
    company = await createCompanyRepository(runtime).write(actor.id, {
      name: "Review QA " + randomUUID(),
      website_url: "https://" + randomUUID() + ".example.test",
    });
  const job = await createJobManagement(runtime).manual(actor.id, {
    company_id: company.id,
    input: {
      title: "Unrecognized QA " + randomUUID().slice(0, 6),
      description_html: "<p>Figma requirements for an ambiguous position.</p>",
      apply_url: "https://example.test/job/" + randomUUID(),
    },
  });
  const original = (
    await db.query("select title_original from public.jobs where id=$1", [
      job.id,
    ])
  ).rows[0].title_original;
  await page.goto("/admin/intelligence/review");
  await page.getByLabel("Search title", { exact: true }).fill(original);
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await page.getByPlaceholder("Search roles").fill("UX Designer");
  await page.getByLabel("UX Designer", { exact: true }).check();
  await page
    .getByLabel("Correction reason", { exact: true })
    .fill("Verified digital user experience role.");
  await page
    .getByRole("button", { name: "Save protected classification", exact: true })
    .click();
  await expect(
    page.getByText("Review action saved. Manual corrections remain protected."),
  ).toBeVisible();
  expect(
    (
      await db.query(
        "select role_ids from public.classification_overrides where job_id=$1",
        [job.id],
      )
    ).rows[0].role_ids,
  ).toEqual(["ux-designer"]);
  expect(
    (
      await context.request.post(base + "/reprocess", {
        headers: { origin },
        data: { job_ids: [job.id] },
      })
    ).ok(),
  ).toBeTruthy();
});
test("Classification rule configuration rejects unsafe operators and invalid weights", async ({
  context,
}) => {
  await account(context);
  const config = await (
    await context.request.get(base + "/configuration")
  ).json();
  const rejected = await context.request.post(base + "/rules", {
    headers: { origin },
    data: {
      name: "Unsafe regex",
      role_id: "ux-designer",
      conditions: { field: "title", operator: "regex", value: "(a+)+" },
      actions: [{ type: "assign" }],
      expected_version: config.version,
    },
  });
  expect(rejected.status()).toBe(400);
  expect(
    (
      await context.request.patch(base + "/settings", {
        headers: { origin },
        data: {
          expected_version: config.version,
          configuration: { title_weight: 90, skill_weight: 50 },
        },
      })
    ).status(),
  ).toBe(400);
});

test("Role builder: add a role, attach titles and skills by drag and drop, all audited and used by matching", async ({
  page,
  context,
}) => {
  const user = await account(context);
  const tag = randomUUID().slice(0, 6);
  const roleName = `QA Builder Role ${tag}`;
  const roleId = roleName.toLowerCase().replaceAll(" ", "-");
  const typedTitle = `QA Typed Title ${tag}`;
  await page.goto("/admin/intelligence/roles");
  await expect(page.getByRole("form", { name: "Add a role" })).toBeVisible();

  // 1. Add a role: name, category, family.
  const form = page.getByRole("form", { name: "Add a role" });
  await form.getByLabel("New role").fill(roleName);
  await form.getByRole("combobox", { name: "Category" }).click();
  await page
    .getByRole("option", { name: "Engineering and Technology" })
    .click();
  await form.getByRole("combobox", { name: "Family" }).click();
  await page.getByRole("option").nth(1).click();
  await form.getByRole("button", { name: "Add role" }).click();
  await expect(page.locator(".rb-message")).toContainText(
    `Created ${roleName}`,
  );
  const board = page.getByRole("region", { name: "Selected role" });
  await expect(board.getByRole("heading", { name: roleName })).toBeVisible();

  // 2. Type a job title under it.
  await board.getByLabel("Type a job title").fill(typedTitle);
  await board.getByRole("button", { name: "Add title" }).click();
  const titles = board.getByRole("group", {
    name: `Job titles under ${roleName}`,
  });
  await expect(titles.getByText(typedTitle)).toBeVisible();

  // 3. Drag a skill from the library onto the role.
  const library = page.getByRole("region", {
    name: "Titles and skills to add",
  });
  await library.getByRole("tab", { name: "Skills" }).click();
  await library.getByLabel("Find a skill").fill("Figma");
  const skillChip = library
    .locator(".rb-chip-source")
    .filter({ hasText: /^Figma$/ })
    .first();
  const skills = board.getByRole("group", { name: `Skills of ${roleName}` });
  // The whole role card takes drops; titles go to titles, skills to skills.
  await skillChip.dragTo(board, { targetPosition: { x: 40, y: 20 } });
  await expect(
    skills.getByRole("button", { name: "Remove Figma" }),
  ).toBeVisible();
  await expect(
    skills.getByRole("button", { name: /Figma: Core/ }),
  ).toBeVisible();

  // 4. Change its weight label: Core -> Supporting.
  await skills.getByRole("button", { name: /Figma: Core/ }).click();
  await expect(
    skills.getByRole("button", { name: /Figma: Supporting/ }),
  ).toBeVisible();

  // 5. Drag the title onto another role in the list to move it there.
  const roleList = page.getByRole("region", { name: "Roles" });
  await roleList.getByLabel("Find a role").fill("UX Designer");
  await titles
    .locator(".rb-chip")
    .filter({ hasText: typedTitle })
    .dragTo(roleList.getByRole("button", { name: /^UX Designer/ }));
  await expect(page.locator(".rb-message")).toContainText(
    `Moved “${typedTitle}” to UX Designer`,
  );
  await expect(titles.getByText(typedTitle)).toHaveCount(0);

  // Stored in the existing tables, by this admin.
  const role = (
    await db.query("select * from public.job_roles where id=$1", [roleId])
  ).rows[0];
  expect(role).toMatchObject({
    name: roleName,
    created_by: user.id,
    is_enabled: true,
    onboarding_enabled: true,
  });
  const alias = (
    await db.query("select * from public.role_aliases where title=$1", [
      typedTitle,
    ])
  ).rows[0];
  expect(alias.role_id).toBe("ux-designer");
  const link = (
    await db.query(
      "select rs.* from public.role_skills rs join public.skills s on s.id=rs.skill_id where rs.role_id=$1 and s.name='Figma'",
      [roleId],
    )
  ).rows[0];
  expect(link.indicator).toBe("supporting");
  // Every change is in the Job Intelligence activity log with this admin as actor.
  const events = (
    await db.query(
      "select event from public.classification_logs where actor_id=$1 order by created_at",
      [user.id],
    )
  ).rows.map((r) => r.event);
  expect(events).toEqual([
    "roles.created",
    "aliases.created",
    "role_skills.created",
    "role_skills.updated",
    "aliases.updated",
  ]);

  // The job-title matcher now uses the attached title for a config role.
  const { loadRoleRules } = await import("../server/roles/repository");
  const { tagTitle } = await import("../server/roles/title-tagging");
  expect(tagTitle(typedTitle, await loadRoleRules(db)).role_id).toBe(
    "ux-designer",
  );

  // 6. Remove the skill again.
  await skills.getByRole("button", { name: "Remove Figma" }).click();
  await expect(
    skills.getByRole("button", { name: "Remove Figma" }),
  ).toHaveCount(0);
  expect(
    (
      await db.query(
        "select count(*)::int n from public.role_skills where id=$1",
        [link.id],
      )
    ).rows[0].n,
  ).toBe(0);
  await db
    .query("delete from public.role_aliases where id=$1", [alias.id])
    .catch(() => {});
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBeTruthy();
});

test("Jobs by role: admin only, counts match the database, sortable", async ({
  page,
  context,
  browser,
}) => {
  expect((await context.request.get(base + "/role-jobs")).status()).toBe(401);
  const customer = await browser.newContext();
  await account(customer, "user");
  expect(
    (await customer.request.get(origin + base + "/role-jobs")).status(),
  ).toBe(403);
  await customer.close();
  await account(context);

  // Every role, most jobs all time first, read page by page.
  const all: Record<string, number>[] = [];
  let summary: Record<string, number> = {};
  for (let pageNo = 1; pageNo < 50; pageNo++) {
    const res = await context.request.get(
      `${base}/role-jobs?status=all&sort=jobs_total&dir=desc&page=${pageNo}`,
    );
    expect(res.status()).toBe(200);
    const body = await res.json();
    summary = body.summary;
    all.push(...body.rows);
    if (pageNo * body.page_size >= body.total) break;
  }
  const roleCount = (
    await db.query("select count(*)::int n from public.job_roles")
  ).rows[0].n;
  expect(all.length).toBe(roleCount);
  for (let i = 1; i < all.length; i++)
    expect(all[i - 1].jobs_total).toBeGreaterThanOrEqual(all[i].jobs_total);
  // The per-role totals add up to the jobs that have a role.
  expect(all.reduce((n, r) => n + r.jobs_total, 0)).toBe(
    summary.with_role_total,
  );
  const truth = (
    await db.query(
      `select count(*)::int total,
              count(t.role_id)::int with_role,
              count(*) filter (where j.first_seen_at>=now()-interval '24 hours')::int d1
         from public.jobs j left join public.job_role_tags t on t.job_id=j.id`,
    )
  ).rows[0];
  expect(summary.jobs_total).toBe(truth.total);
  expect(summary.with_role_total).toBe(truth.with_role);
  expect(summary.jobs_24h).toBe(truth.d1);
  for (const row of all)
    (expect(row.jobs_24h).toBeLessThanOrEqual(row.jobs_7d),
      expect(row.jobs_month).toBeLessThanOrEqual(row.jobs_total));

  // Unknown sort and status values fall back safely.
  const odd = await context.request.get(
    `${base}/role-jobs?sort=drop%20table&status=x&dir=sideways`,
  );
  expect(odd.status()).toBe(200);
  expect((await odd.json()).sort).toBe("jobs_24h");

  // The page: stats, table, sort by clicking a column.
  await page.goto("/admin/intelligence/role-jobs");
  await expect(
    page.getByRole("tab", { name: "Jobs by role", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Jobs found · all time")).toBeVisible();
  const table = page.locator(".rj-table table");
  await expect(table.locator("tbody tr").first()).toBeVisible();
  await table.getByRole("button", { name: "All time", exact: true }).click();
  await expect(page).toHaveURL(/sort=jobs_total/);
  await expect(page).toHaveURL(/dir=desc/);
  await expect(
    table.getByRole("columnheader", { name: "All time" }),
  ).toHaveAttribute("aria-sort", "descending");
  const cells = table.locator('tbody tr td [data-active="true"]');
  await expect(cells.first()).toBeVisible();
  const values = (await cells.allTextContents()).map((t) =>
    Number(t.replaceAll(",", "")),
  );
  for (let i = 1; i < values.length; i++)
    expect(values[i - 1]).toBeGreaterThanOrEqual(values[i]);
  // The sort menu does the same.
  await page.getByRole("combobox", { name: "Sort by" }).click();
  await page.getByRole("option", { name: "Role name, A to Z" }).click();
  await expect(page).toHaveURL(/sort=name/);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBeTruthy();
});
