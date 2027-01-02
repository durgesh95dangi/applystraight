import { testOrigin, testDatabasePort } from "./qa-env";
import { test, expect, type BrowserContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { createSyncWorker } from "../server/sync/worker";
import { createMonitoringRepository } from "../server/monitoring/repository";
import { leverPosting } from "./fixtures/providers";
const origin = testOrigin;
const config = {
  host: "127.0.0.1",
  port: testDatabasePort,
  user: "postgres",
  database: "postgres",
  password: process.env.DIRECTAPPLY_TEST_DB_PASSWORD,
};
const db = new Pool(config),
  restricted = new Pool({
    ...config,
    options: "-c role=directapply_worker",
    max: 16,
  });
test.beforeEach(async () => {
  await db.query('delete from directapply_auth."rateLimit"');
});
test.afterAll(async () => {
  await restricted.end();
  await db.end();
});
async function account(context: BrowserContext, role = "admin") {
  const email = randomUUID() + "@example.test",
    password = randomUUID() + "Aa1!";
  const response = await context.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: { name: "Completion QA", email, password },
  });
  expect(response.status()).toBe(200);
  const { user } = await response.json();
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
test("Step 12 administrative APIs reject anonymous regular users CSRF and mass assignment", async ({
  context,
  browser,
}) => {
  const paths = [
    "company-imports",
    "company-imports/template",
    "monitoring",
    "monitoring/alerts",
    "users",
    "audit-logs",
    "settings",
    "exports/companies",
    "exports/boards",
    "exports/synchronization",
    "exports/quality",
  ];
  for (const path of paths)
    expect((await context.request.get("/api/admin/" + path)).status()).toBe(
      401,
    );
  const customer = await browser.newContext();
  await account(customer, "user");
  for (const path of paths)
    expect(
      (await customer.request.get(origin + "/api/admin/" + path)).status(),
    ).toBe(403);
  await customer.close();
  const actor = await account(context);
  expect(
    (
      await context.request.patch("/api/admin/settings", {
        headers: { origin: "https://evil.test" },
        data: { version: 1 },
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await context.request.post("/api/admin/users/" + actor.id + "/actions", {
        headers: { origin },
        data: { action: "restore", reason: "QA", role: "admin" },
      })
    ).status(),
  ).toBe(400);
  const text = JSON.stringify(
    await (await context.request.get("/api/admin/users/" + actor.id)).json(),
  );
  expect(text).not.toMatch(
    /password|accessToken|sessionToken|credential|passwordHash/,
  );
  expect(
    (
      await context.request.post("/api/admin/company-imports", {
        headers: {
          origin,
          "X-Filename": "bad.exe",
          "Content-Type": "text/csv",
        },
        data: "Company,Website\nA,https://a.example.test",
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await context.request.get("/api/admin/monitoring?from=2026-02-31")
    ).status(),
  ).toBe(400);
});
test("CSV preview persists without automatic scraping until company Sync Now", async ({
  context,
  page,
}, info) => {
  await account(context);
  const key = "csv-" + randomUUID(),
    domain = key + ".example.test";
  const csv =
    'Company,Website,Careers\n"CSV, Example",https://' +
    domain +
    ",https://jobs.lever.co/" +
    key +
    '\n"CSV, Example",https://' +
    domain +
    ",https://jobs.lever.co/" +
    key +
    "\nInvalid,ftp://bad.example.test,\n";
  const worker = createSyncWorker(restricted, async () =>
    Response.json([leverPosting(1, key)]),
  );
  await worker.start();
  try {
    await page.goto("/admin/companies/import");
    const template = await context.request.get(
      "/api/admin/company-imports/template",
    );
    expect(template.status()).toBe(200);
    expect(await template.text()).not.toContain("sync_interval_minutes");
    await page.getByLabel("CSV file", { exact: true }).setInputFiles({
      name: "qa.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csv),
    });
    await page.getByRole("button", { name: "Upload CSV", exact: true }).click();
    await expect(page).toHaveURL(/\/import\/[a-f0-9-]+$/);
    const id = page.url().split("/").at(-1)!;
    await expect(
      page.getByRole("button", { name: "Validate mapped records" }),
    ).toBeVisible();
    expect(
      (
        await db.query(
          "select count(*)::int n from public.companies where website_domain=$1",
          [domain],
        )
      ).rows[0].n,
    ).toBe(0);
    await page.getByRole("button", { name: "Validate mapped records" }).click();
    await expect
      .poll(
        async () =>
          (
            await db.query(
              "select status from public.company_import_batches where id=$1",
              [id],
            )
          ).rows[0].status,
      )
      .toBe("validating");
    await worker.tick();
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Confirm import preferences" }),
    ).toBeVisible();
    await expect(
      page.getByText("duplicate / pending", { exact: true }),
    ).toBeVisible();
    await page.getByLabel("Select import row 3").check();
    await page.getByRole("button", { name: "Exclude selected rows" }).click();
    await expect(page.getByText("3 · Excluded", { exact: true })).toBeVisible();
    await page.screenshot({
      path: ".local-checks/step12/preview-" + info.project.name + ".png",
      fullPage: true,
    });
    const confirmButton = page.getByRole("button", {
      name: "Confirm and start background import",
    });
    await confirmButton.scrollIntoViewIfNeeded();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBeTruthy();
    await page
      .getByRole("button", { name: "Confirm and start background import" })
      .click({ timeout: 10000 });
    await expect(
      page.getByRole("heading", { name: "Confirm import preferences" }),
    ).toHaveCount(0);
    await page.close();
    for (let i = 0; i < 15; i++) {
      await worker.tick();
      await worker.heartbeat();
      const n = (
        await db.query(
          "select (select count(*) from public.admin_tasks where batch_id=$1 and status in ('pending','running','retry'))+(select count(*) from public.sync_runs where import_batch_id=$1 and status in ('pending','running','retry')) n",
          [id],
        )
      ).rows[0].n;
      if (!Number(n)) break;
    }
    const reopened = await context.newPage();
    await reopened.goto("/admin/companies/import/" + id);
    await expect(
      reopened
        .getByRole("status")
        .filter({ hasText: "Import status: completed" }),
    ).toBeVisible();
    const result = await (
      await context.request.get("/api/admin/company-imports/" + id)
    ).json();
    expect(result.batch.companies_created).toBe(1);
    expect(result.batch.boards_created).toBe(1);
    expect(result.batch.skipped_rows).toBe(2);
    const companyId = result.rows.find((r: any) => r.company_id)?.company_id;
    expect(
      (
        await db.query(
          "select count(*)::int n from public.jobs where company_id=$1",
          [companyId],
        )
      ).rows[0].n,
    ).toBe(0);
    expect(
      (
        await context.request.post(
          "/api/admin/companies/" + companyId + "/sync",
          { headers: { origin } },
        )
      ).status(),
    ).toBe(202);
    await worker.tick();
    const {
      rows: [counts],
    } = await db.query(
      "select count(*)::int jobs,count(*) filter(where normalization_version is not null)::int normalized from public.jobs where company_id=$1",
      [result.rows.find((r: any) => r.company_id)?.company_id],
    );
    expect(counts).toEqual({ jobs: 1, normalized: 1 });
    expect(
      (
        await context.request.get(
          "/api/admin/company-imports/" + id + "/export?invalid=true",
        )
      ).headers()["content-type"],
    ).toContain("text/csv");
    await reopened.goto("/admin/dashboard");
    await expect(
      reopened.getByRole("region", { name: "System health", exact: true }),
    ).toBeVisible();
    await reopened.goto("/admin/companies/import/history");
    await expect(
      reopened.locator('a[href="/admin/companies/import/' + id + '"]'),
    ).toBeVisible();
    await reopened.close();
  } finally {
    await worker.stop();
  }
});
test("user suspension revokes sessions restoration settings exports and audit log are usable", async ({
  context,
  browser,
  page,
}) => {
  await account(context);
  const customer = await browser.newContext(),
    target = await account(customer, "user");
  const path = "/api/admin/users/" + target.id + "/actions";
  expect(
    (
      await context.request.post(path, {
        headers: { origin },
        data: { action: "suspend", reason: "Controlled QA suspension" },
      })
    ).ok(),
  ).toBeTruthy();
  expect((await customer.request.get(origin + "/api/profile")).status()).toBe(
    401,
  );
  expect(
    (
      await context.request.post(path, {
        headers: { origin },
        data: { action: "restore", reason: "Controlled QA restoration" },
      })
    ).ok(),
  ).toBeTruthy();
  const settings = await (
    await context.request.get("/api/admin/settings")
  ).json();
  const changed = await context.request.patch("/api/admin/settings", {
    headers: { origin },
    data: { version: settings.version, application_name: "ApplyStraight" },
  });
  expect(changed.status()).toBe(200);
  expect(
    (
      await context.request.patch("/api/admin/settings", {
        headers: { origin },
        data: { version: settings.version, application_name: "Stale" },
      })
    ).status(),
  ).toBe(409);
  for (const path of ["companies", "boards", "synchronization", "quality"])
    expect(
      (await context.request.get("/api/admin/exports/" + path)).status(),
    ).toBe(200);
  for (const [path, title] of [
    ["users", "Users"],
    ["audit-logs", "Audit Logs"],
    ["settings", "Settings"],
    ["monitoring", "Monitoring"],
  ]) {
    await page.goto("/admin/" + path);
    await expect(
      page.getByRole("heading", { name: title, exact: true, level: 1 }),
    ).toBeVisible();
    await expect(page.getByText("Planned module", { exact: true })).toHaveCount(
      0,
    );
  }
  await customer.close();
});
test("the Users page shows what each customer chose at sign-up", async ({
  context,
  browser,
  page,
}) => {
  await account(context);
  const answered = await browser.newContext(),
    blank = await browser.newContext(),
    customer = await account(answered, "user"),
    newcomer = await account(blank, "user");
  const role = (
    await db.query(
      "select id,name from public.job_roles where is_enabled order by id limit 1",
    )
  ).rows[0];
  for (const data of [
    {
      step: "role",
      roles: [
        { normalized_role_id: role.id },
        { custom_role_text: "Lighthouse keeper" },
      ],
    },
    {
      step: "preferences",
      skip: false,
      locations: [],
      workplace_types: ["onsite"],
      experience_level: "junior",
    },
  ])
    expect(
      (
        await answered.request.patch(origin + "/api/customer/onboarding/step", {
          headers: { origin },
          data,
        })
      ).status(),
    ).toBe(200);
  // A customer still cannot read the admin list.
  expect(
    (await answered.request.get(origin + "/api/admin/users")).status(),
  ).toBe(403);

  await page.goto("/admin/users?q=" + encodeURIComponent(customer.email));
  const row = page.getByRole("row").filter({ hasText: customer.email });
  for (const text of [
    "Completion QA",
    "Office",
    role.name + ", Lighthouse keeper",
    "1 to 3 years",
  ])
    await expect(row.getByText(text, { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Manage " + customer.email, exact: true })
    .click();
  const facts = page.locator(".cmp-facts");
  await expect(facts).toContainText(role.name + ", Lighthouse keeper");
  await expect(facts).toContainText("Office");
  await expect(facts).toContainText("1 to 3 years");

  // Someone who has not answered gets no made-up answer, and no one else's.
  await page.goto("/admin/users?q=" + encodeURIComponent(newcomer.email));
  await expect(
    page
      .getByRole("row")
      .filter({ hasText: newcomer.email })
      .getByText("Not answered", { exact: true }),
  ).toHaveCount(3);
  await answered.close();
  await blank.close();
});
test("monitoring filters dates quality alerts and source freshness use actual database evidence", async ({
  context,
  page,
}, info) => {
  await account(context);
  const monitor = createMonitoringRepository(db);
  await monitor.sample();
  const overview = await (
    await context.request.get("/api/admin/monitoring")
  ).json();
  expect(overview.database.status).toBe("healthy");
  expect(overview.providers).toHaveLength(11);
  const actual = (await db.query("select count(*)::int n from public.jobs"))
    .rows[0].n;
  expect(overview.freshness.total).toBe(actual);
  expect(overview.quality.summary.total).toBe(actual);
  expect(overview.quality.summary.missing_salary_is_blocking).toBe(false);
  for (const tab of [
    "Overview",
    "Providers",
    "Queue",
    "Workers",
    "Freshness",
    "Quality",
    "Imports",
    "Alerts",
  ]) {
    await page.goto("/admin/monitoring?tab=" + tab);
    await expect(
      page.getByRole("heading", { name: "Monitoring", exact: true, level: 1 }),
    ).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
  }
  await page.screenshot({
    path: ".local-checks/step12/monitoring-" + info.project.name + ".png",
    fullPage: true,
  });
});
