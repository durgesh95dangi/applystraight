// Admin period filter (29 Dec 2026): Today, This week (from Monday), This
// month and This year, India time, on Jobs, Companies, Dashboard and Insights.
// The API counts must match the database for the same period start, and the
// choice is kept in the URL and remembered per page.
import { testOrigin, testDatabasePort } from "./qa-env";
import { test, expect, type BrowserContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { periodStart } from "../src/shared/period.ts";
const origin = testOrigin;
test.use({ actionTimeout: 15000, navigationTimeout: 30000 });
const db = new Pool({
  host: "127.0.0.1",
  port: testDatabasePort,
  user: "postgres",
  database: "postgres",
  password: process.env.DIRECTAPPLY_TEST_DB_PASSWORD,
});
test.skip(({ isMobile }) => isMobile, "Desktop admin pages");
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
    data: { email, password, name: "Period filter administrator" },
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
const count = async (sql: string, values: unknown[]) =>
  (await db.query(sql, values)).rows[0].n as number;
/** GET JSON, failing with the server's answer when it is not 200. */
async function getJson(
  api: import("@playwright/test").APIRequestContext,
  path: string,
) {
  const response = await api.get(path);
  expect(response.status(), path + " → " + (await response.text())).toBe(200);
  return response.json();
}

test("period API: jobs, companies and dashboard count from the India-time period start", async ({
  context,
}) => {
  await login(context);
  const api = context.request;
  for (const period of ["today", "week", "month", "year"] as const) {
    const start = periodStart(period)!;
    const found = await count(
      "select count(*)::int n from public.jobs where first_seen_at>=$1 and first_seen_at<=now()",
      [start],
    );
    const posted = await count(
      "select count(*)::int n from public.jobs where source_published_at>=$1 and source_published_at<=now()",
      [start],
    );
    const added = await count(
      "select count(*)::int n from public.companies where created_at>=$1",
      [start],
    );

    const jobs = await getJson(api, `/api/admin/jobs?period=${period}`);
    expect(jobs.summary.total).toBe(found);
    expect(jobs.total).toBeLessThanOrEqual(found);
    expect(jobs.summary.period).toMatchObject({
      key: period,
      basis: "found",
      start: start.toISOString(),
    });
    for (const item of jobs.items)
      expect(Date.parse(item.first_seen_at)).toBeGreaterThanOrEqual(+start);

    const byPosted = await getJson(
      api,
      `/api/admin/jobs?period=${period}&period_basis=posted`,
    );
    expect(byPosted.summary.total).toBe(posted);

    const companies = await getJson(
      api,
      `/api/admin/companies?period=${period}`,
    );
    expect(companies.summary.added_in_period).toBe(added);
    expect(companies.jobs_window).toBe(period);

    const dashboard = await getJson(
      api,
      `/api/admin/dashboard?period=${period}`,
    );
    expect(dashboard.jobs.total).toBe(found);
    expect(dashboard.summary.added_in_period).toBe(added);
    expect(dashboard.period.key).toBe(period);
  }
  // All time stays as before: no period fields change the old answers.
  const all = await getJson(api, "/api/admin/companies");
  expect(all.jobs_window).toBe("24h");
  // Unknown values are refused.
  expect((await api.get("/api/admin/jobs?period=decade")).status()).toBe(400);
  expect((await api.get("/api/admin/companies?period=decade")).status()).toBe(
    400,
  );
  expect(
    (await api.get("/api/admin/jobs?period=week&period_basis=x")).status(),
  ).toBe(400);
  // Insights: Year has 12 monthly columns.
  const year = await getJson(
    api,
    "/api/admin/insights?view=year&basis=found&offset=0",
  );
  expect(year.series).toHaveLength(12);
});

/** Choose an option in a title-row dropdown (shadcn Select). */
async function choose(
  page: import("@playwright/test").Page,
  label: string,
  option: string,
) {
  await page.getByRole("combobox", { name: label }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

test("period dropdown sits in the title row, is kept in the URL and remembered per page", async ({
  page,
  context,
}) => {
  await login(context);
  await page.setViewportSize({ width: 1536, height: 1000 });
  await page.goto("/admin/jobs");
  const jobs = page.getByRole("combobox", { name: "Show jobs for" });
  // In the title row, on the right of the title.
  await expect(
    page
      .locator(".adm-page-header")
      .getByRole("combobox", { name: "Show jobs for" }),
  ).toBeVisible();
  await expect(jobs).toContainText("All time");
  await choose(page, "Show jobs for", "This week");
  await expect(page).toHaveURL(/period=week/);
  await expect(jobs).toContainText("This week");
  await expect(page.locator(".adm-period-range")).toBeVisible();
  // The count basis appears beside it once a period is chosen.
  await choose(page, "Count each job by", "Posted on career page");
  await expect(page).toHaveURL(/period_basis=posted/);
  // The job tabs keep the period.
  await page
    .getByRole("navigation", { name: "Job views" })
    .getByRole("link", { name: "Published" })
    .click();
  await expect(page).toHaveURL(/view=published.*period=week/);
  // Opening the page again without ?period= restores the last choice.
  await page.goto("/admin/jobs");
  await expect(page).toHaveURL(/period=week/);
  // Each page remembers its own choice: Companies is still all time.
  await page.goto("/admin/companies");
  await expect(
    page.getByRole("combobox", { name: "Show companies for" }),
  ).toContainText("All time");
  await choose(page, "Show companies for", "This month");
  await expect(page).toHaveURL(/period=month/);
  await expect(
    page
      .getByRole("columnheader", { name: /Jobs · this month/ })
      .or(page.getByText("Start your company registry"))
      .or(page.getByText("No companies match")),
  ).toBeVisible();
  await page.goto("/admin/dashboard");
  await choose(page, "Show dashboard for", "Today");
  await expect(page).toHaveURL(/period=today/);
  await expect(
    page.locator(".adm-stat-title", { hasText: "Found today" }),
  ).toBeVisible();
  // Insights: Day / Week / Month / Year is a dropdown in the title row too.
  await page.goto("/admin/insights");
  await choose(page, "Show jobs by", "Year");
  await expect(
    page.getByText("Jobs per month, January to December"),
  ).toBeVisible();
});
