import { testOrigin, testDatabasePort } from "./qa-env";
import { test, expect, type BrowserContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { createCompanyRepository } from "../server/companies/repository";
import { createBoardRepository } from "../server/ats/repository";
import { createSyncWorker } from "../server/sync/worker";
import { leverPosting } from "./fixtures/providers";
const origin = testOrigin,
  config = {
    host: "127.0.0.1",
    port: testDatabasePort,
    user: "postgres",
    database: "postgres",
    password: process.env.DIRECTAPPLY_TEST_DB_PASSWORD,
  };
const db = new Pool(config),
  web = new Pool({ ...config, options: "-c role=directapply_server" }),
  workerPool = new Pool({
    ...config,
    options: "-c role=directapply_worker",
    max: 12,
  });
test.beforeEach(async () => {
  await db.query('delete from directapply_auth."rateLimit"');
});
test.afterAll(async () => {
  await workerPool.end();
  await web.end();
  await db.end();
});

test("company creation persists defaults and custom schedules atomically from the form", async ({
  context,
  page,
}) => {
  const actor = await account(context);
  const domain = randomUUID() + ".example.test";
  let response = await context.request.post("/api/admin/companies", {
    headers: { origin },
    data: {
      name: "Default schedule company",
      website_url: "https://" + domain,
    },
  });
  expect(response.status()).toBe(201);
  const company = await response.json();
  let schedule = await (
    await context.request.get("/api/admin/companies/" + company.id + "/sync")
  ).json();
  expect(schedule).toMatchObject({
    enabled: true,
    timezone: "Asia/Kolkata",
    version: 1,
  });
  expect(schedule.daily_times.map((t: string) => t.slice(0, 5))).toEqual([
    "09:00",
    "21:00",
  ]);
  expect(new Date(schedule.next_run_at).getTime()).toBeGreaterThan(Date.now());
  const badDomain = randomUUID() + ".example.test";
  for (const invalid of [
    { enabled: true, timezone: "Bad/Timezone", daily_times: ["09:00"] },
    { enabled: true, timezone: "UTC", daily_times: ["09:00", "09:05"] },
    { enabled: true, timezone: "UTC", daily_times: ["25:00"] },
  ]) {
    response = await context.request.post("/api/admin/companies", {
      headers: { origin },
      data: {
        name: "Must roll back",
        website_url: "https://" + badDomain,
        sync_schedule: invalid,
      },
    });
    expect(response.status()).toBe(400);
    expect(
      (
        await db.query(
          "select count(*)::int n from public.companies where website_domain=$1",
          [badDomain],
        )
      ).rows[0].n,
    ).toBe(0);
  }
  await page.goto("/admin/companies/new");
  await expect(
    page.getByRole("heading", { name: "Recurring scraping schedule" }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Enable recurring synchronization for this company"),
  ).toBeChecked();
  await expect(page.getByLabel("Run 1 time", { exact: true })).toHaveValue(
    "09:00",
  );
  await expect(page.getByLabel("Run 2 time", { exact: true })).toHaveValue(
    "21:00",
  );
  await page.screenshot({
    path: "qa/evidence/admin-ux/add-company-default-schedule.png",
    fullPage: true,
  });
  const customDomain = randomUUID() + ".example.test";
  await page
    .getByLabel("Company name", { exact: false })
    .fill("Custom schedule company");
  await page
    .getByLabel("Official website URL", { exact: false })
    .fill("https://" + customDomain);
  await page.getByRole("combobox", { name: "Runs per day" }).click();
  await page
    .getByRole("option", { name: "Three times daily", exact: true })
    .click();
  for (const [index, time] of ["08:00", "14:00", "20:00"].entries())
    await page
      .getByLabel("Run " + (index + 1) + " time", { exact: true })
      .fill(time);
  await page.getByRole("button", { name: "Save Company", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/companies\/[a-f0-9-]+$/);
  const id = page.url().split("/").at(-1)!;
  schedule = await (
    await context.request.get("/api/admin/companies/" + id + "/sync")
  ).json();
  expect(schedule.enabled).toBe(true);
  expect(schedule.daily_times.map((t: string) => t.slice(0, 5))).toEqual([
    "08:00",
    "14:00",
    "20:00",
  ]);
  expect(
    (
      await db.query(
        "select daily_times::text[] times from public.company_sync_schedules where company_id=$1",
        [id],
      )
    ).rows[0].times,
  ).toEqual(["08:00:00", "14:00:00", "20:00:00"]);
  const b = await board(actor, id);
  const repo = (await import("../server/sync/repository")).createSyncRepository(
    workerPool,
  );
  await db.query(
    "update public.company_sync_schedules set next_run_at=now()-interval '1 minute' where company_id=$1",
    [id],
  );
  await repo.schedule();
  const worker = createSyncWorker(workerPool, async () =>
    Response.json([leverPosting(1)]),
  );
  try {
    await worker.start();
    await worker.tick();
    await expect
      .poll(
        async () =>
          (
            await db.query(
              "select status from public.sync_runs where board_id=$1",
              [b.id],
            )
          ).rows[0].status,
      )
      .toBe("completed");
  } finally {
    await worker.stop();
  }
  expect(
    (
      await db.query(
        "select count(*)::int n from public.jobs where company_id=$1",
        [id],
      )
    ).rows[0].n,
  ).toBe(0); // Lever supplied no publication timestamp.
  response = await context.request.post("/api/admin/companies", {
    headers: { origin },
    data: {
      name: "Recurrence disabled",
      website_url: "https://" + randomUUID() + ".example.test",
      sync_schedule: {
        enabled: false,
        timezone: "UTC",
        daily_times: ["12:00"],
      },
    },
  });
  expect(response.status()).toBe(201);
  const disabled = await response.json();
  expect(
    await (
      await context.request.get("/api/admin/companies/" + disabled.id + "/sync")
    ).json(),
  ).toMatchObject({ enabled: false, next_run_at: null, timezone: "UTC" });
});

test("only company schedules can dispatch recurring scraping", async ({
  context,
  page,
}) => {
  const actor = await account(context),
    b = await board(actor);
  const repo = (await import("../server/sync/repository")).createSyncRepository(
    workerPool,
  );
  const scheduleRepo = (
    await import("../server/sync/company-schedules")
  ).createCompanyScheduleRepository(web);
  // Legacy board flags cannot enable scraping, even if an old client writes them.
  await db.query(
    "update public.sync_board_settings set sync_enabled=true,interval_minutes=30,next_sync_at=now()-interval '1 day' where board_id=$1",
    [b.id],
  );
  await repo.schedule();
  expect(
    (
      await db.query(
        "select count(*)::int n from public.sync_runs where company_id=$1",
        [b.company_id],
      )
    ).rows[0].n,
  ).toBe(0);
  const config = await repo.settings();
  expect(config.configuration).not.toHaveProperty("paused");
  expect(config.configuration).not.toHaveProperty("interval_minutes");
  expect((await context.request.get("/api/admin/sync")).ok()).toBeTruthy();
  for (const action of [
    "enable_sync",
    "disable_sync",
    "set_interval",
    "sync_now",
  ])
    expect(
      (
        await context.request.post("/api/admin/companies/bulk", {
          headers: { origin },
          data: { action, ids: [b.company_id] },
        })
      ).status(),
    ).toBe(400);
  expect(
    (
      await context.request.post("/api/admin/boards/" + b.id + "/sync", {
        headers: { origin },
      })
    ).status(),
  ).toBe(405);
  expect(
    (
      await context.request.patch("/api/admin/sync/settings", {
        headers: { origin },
        data: { version: config.version, paused: false },
      })
    ).status(),
  ).toBe(404);
  await expect(
    (await import("../server/sync/repository"))
      .createSyncRepository(web)
      .saveSettings(actor, { version: config.version, paused: false }),
  ).rejects.toMatchObject({ status: 400 });
  let schedule = await scheduleRepo.save(b.company_id, actor, {
    version: 1,
    enabled: true,
    timezone: "Asia/Kolkata",
    daily_times: ["09:00", "21:00"],
  });
  expect(schedule).not.toHaveProperty("global_paused");
  await db.query(
    "update public.company_sync_schedules set next_run_at=now()-interval '1 minute' where company_id=$1",
    [b.company_id],
  );
  await repo.schedule();
  expect(
    (
      await db.query(
        "select count(*)::int n from public.sync_runs where company_id=$1",
        [b.company_id],
      )
    ).rows[0].n,
  ).toBe(1);
  schedule = await scheduleRepo.save(b.company_id, actor, {
    version: schedule.version,
    enabled: false,
    timezone: "Asia/Kolkata",
    daily_times: ["09:00", "21:00"],
  });
  expect(schedule.next_run_at).toBeNull();
  let requests = 0;
  const worker = createSyncWorker(workerPool, async () => {
    requests++;
    return Response.json([leverPosting(1)]);
  });
  try {
    await worker.start();
    await worker.tick();
    await expect
      .poll(
        async () =>
          (
            await db.query(
              "select status from public.sync_runs where board_id=$1",
              [b.id],
            )
          ).rows[0].status,
      )
      .toBe("skipped");
  } finally {
    await worker.stop();
  }
  expect(requests).toBe(0);
  await repo.schedule();
  expect(
    (
      await db.query(
        "select count(*)::int n from public.sync_runs where company_id=$1",
        [b.company_id],
      )
    ).rows[0].n,
  ).toBe(1);
  await page.goto("/admin/sync?tab=Settings");
  await expect(
    page.getByRole("heading", { name: "Company synchronization monitoring" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Settings", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Save global settings" }),
  ).toHaveCount(0);
});
async function account(context: BrowserContext, role = "admin") {
  const email = randomUUID() + "@example.test",
    password = randomUUID() + "Aa1!";
  const response = await context.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: { name: "Synchronization administrator", email, password },
  });
  expect(response.ok()).toBeTruthy();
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
  return user.id;
}
async function board(
  actor: string,
  companyId?: string,
  provider: "lever" | "greenhouse" = "lever",
) {
  const company = companyId
      ? { id: companyId }
      : await createCompanyRepository(web).write(actor, {
          name: "Sync browser " + randomUUID(),
          website_url: "https://" + randomUUID() + ".example.test",
        }),
    identifier = "browser-" + randomUUID();
  return createBoardRepository(web).write(
    actor,
    {
      company_id: company.id,
      provider,
      api_region: "global",
      board_identifier: identifier,
      board_name: identifier,
      board_url:
        (provider === "lever"
          ? "https://jobs.lever.co/"
          : "https://job-boards.greenhouse.io/") + identifier,
      is_enabled: true,
    },
    undefined,
    undefined,
    {
      provider,
      board_identifier: identifier,
      status: "connected",
      http_status: 200,
      job_count: 1,
      response_time_ms: 1,
      tested_at: new Date().toISOString(),
      error_code: null,
      error_message: null,
    },
  );
}

test("synchronization APIs require administrators, trusted origins and bounded input", async ({
  context,
  browser,
}) => {
  expect((await context.request.get("/api/admin/sync")).status()).toBe(401);
  const customer = await browser.newContext();
  await account(customer, "user");
  expect(
    (await customer.request.get(origin + "/api/admin/sync")).status(),
  ).toBe(403);
  await customer.close();
  const actor = await account(context),
    b = await board(actor),
    path = "/api/admin/boards/" + b.id + "/sync";
  expect(
    (
      await context.request.patch("/api/admin/sync/settings", {
        headers: { origin: "https://untrusted.example" },
        data: { version: 1, paused: false },
      })
    ).status(),
  ).toBe(403);

  expect(
    (
      await context.request.patch("/api/admin/sync/settings", {
        headers: { origin },
        data: { version: 1, concurrency: 999 },
      })
    ).status(),
  ).toBe(404);
  expect(
    (
      await context.request.patch(path, {
        headers: { origin },
        data: { version: 1, api_url: "http://127.0.0.1/private" },
      })
    ).status(),
  ).toBe(405);
  expect(
    (await context.request.get("/api/admin/sync?priority=999")).status(),
  ).toBe(400);
  expect(
    (await context.request.get("/api/admin/sync?from=2026-02-30")).status(),
  ).toBe(400);
  const first = await (
      await context.request.post(
        "/api/admin/companies/" + b.company_id + "/sync",
        { headers: { origin } },
      )
    ).json(),
    second = await (
      await context.request.post(
        "/api/admin/companies/" + b.company_id + "/sync",
        { headers: { origin } },
      )
    ).json();
  expect(first.runs[0].id).toBe(second.runs[0].id);
  expect(first.runs[0]).not.toHaveProperty("lease_token");
  expect(second.runs[0]).not.toHaveProperty("lease_token");
  await context.request.post(
    "/api/admin/sync/" + first.runs[0].id + "/cancel",
    {
      headers: { origin },
      data: {},
    },
  );
  expect(
    (
      await context.request.post(
        "/api/admin/sync/" + first.runs[0].id + "/priority",
        {
          headers: { origin },
          data: { priority: 20, endpoint: "http://127.0.0.1" },
        },
      )
    ).status(),
  ).toBe(400);
});

test("board schedule, pause, Sync Now, worker import, history and details work in the browser", async ({
  context,
  page,
}) => {
  page.setDefaultTimeout(10000);
  const actor = await account(context),
    b = await board(actor);
  await page.goto("/admin/companies/" + b.company_id + "?tab=sync");
  await expect(
    page.getByRole("heading", { name: "Company synchronization schedule" }),
  ).toBeVisible();
  await page
    .getByLabel("Enable recurring synchronization for this company")
    .check();
  await page
    .getByRole("button", { name: "Save company schedule", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText(
    "Company schedule saved.",
  );
  await page.getByRole("button", { name: "Sync Now", exact: true }).click();
  await expect(page.getByRole("status")).toContainText(
    "Queued synchronization",
  );
  const worker = createSyncWorker(workerPool, async () =>
    Response.json([leverPosting(1, b.board_identifier)]),
  );
  try {
    await test.step("Start independent worker", () => worker.start(), {
      timeout: 15000,
    });
    await test.step("Process persistent task", () => worker.tick(), {
      timeout: 15000,
    });
  } finally {
    await test.step("Stop independent worker", () => worker.stop(), {
      timeout: 15000,
    });
  }
  await page.goto("/admin/sync?tab=History&board_id=" + b.id);
  const row = page.getByRole("row").filter({ hasText: b.board_name });
  await expect(row).toContainText("completed");
  await expect(row).toContainText("Complete snapshot");
  await row.getByRole("button", { name: "Details", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Task details", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Warnings", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("task.completed", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Workers", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Worker health", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 2,
    ),
  ).toBe(true);
});

test("synchronization settings and filters validate changes without exposing private task data", async ({
  context,
  page,
}) => {
  await account(context);
  await page.goto("/admin/sync");
  await expect(
    page.getByRole("button", { name: "Settings", exact: true }),
  ).toHaveCount(0);
  const historyLoaded = page.waitForResponse(
    (response) =>
      response.url().includes("/api/admin/sync?tab=History") &&
      response.status() === 200,
  );
  await page.getByRole("button", { name: "History", exact: true }).click();
  await historyLoaded;
  await page
    .getByLabel("Company name", { exact: true })
    .fill("No matching company " + randomUUID());
  await page
    .getByRole("button", { name: "Apply filters", exact: true })
    .click();
  await expect(
    page.getByText("No synchronization tasks yet.", { exact: true }),
  ).toBeVisible();
});

test("company daily schedules validate, persist and dispatch all boards in the selected timezone", async ({
  context,
  page,
  browser,
}) => {
  const actor = await account(context),
    b = await board(actor, undefined, "greenhouse");
  const url = "/api/admin/companies/" + b.company_id + "/sync";
  const anonymous = await browser.newContext({ baseURL: origin });
  try {
    expect((await anonymous.request.get(url)).status()).toBe(401);
    await account(anonymous, "user");
    expect((await anonymous.request.get(url)).status()).toBe(403);
  } finally {
    await anonymous.close();
  }
  let response = await context.request.get(url);
  expect(response.status()).toBe(200);
  let schedule = await response.json();
  expect(schedule.version).toBe(1);
  const patch = (data: unknown) =>
    context.request.patch(url, { headers: { origin }, data });
  for (const invalid of [
    { daily_times: ["09:00", "09:00"] },
    { daily_times: ["25:00"] },
    { timezone: "Not/AZone" },
    { daily_times: ["09:00", "09:05"] },
    { enabled: "yes" },
    { unexpected: true },
  ]) {
    expect(
      (
        await patch({
          version: 0,
          enabled: true,
          timezone: "Asia/Kolkata",
          daily_times: ["09:00", "21:00"],
          ...invalid,
        })
      ).status(),
    ).toBe(400);
  }
  expect(
    (
      await context.request.patch(url, {
        headers: { origin: "https://evil.example" },
        data: { version: 0 },
      })
    ).status(),
  ).toBe(403);
  response = await patch({
    version: 1,
    enabled: true,
    timezone: "Asia/Kolkata",
    daily_times: ["09:00", "21:00"],
  });
  expect(response.status(), await response.text()).toBe(200);
  schedule = await response.json();
  expect(schedule.enabled).toBe(true);
  expect(schedule.next_run_at).toBeTruthy();
  expect(
    (
      await patch({
        version: 0,
        enabled: false,
        timezone: "UTC",
        daily_times: ["09:00"],
      })
    ).status(),
  ).toBe(409);
  const next = (
    await db.query(
      "select directapply_auth.next_company_sync('Asia/Kolkata',array['09:00'::time,'21:00'::time],'2026-12-04T04:00:00Z') at",
      [],
    )
  ).rows[0].at;
  expect(next.toISOString()).toBe("2026-12-04T15:30:00.000Z");
  const dst = (
    await db.query(
      "select directapply_auth.next_company_sync('America/New_York',array['09:00'::time],'2026-03-07T15:00:00Z') at",
    )
  ).rows[0].at;
  expect(dst.toISOString()).toBe("2026-03-08T13:00:00.000Z");
  await page.goto("/admin/companies/" + b.company_id + "?tab=sync");
  await expect(
    page.getByRole("heading", { name: "Company synchronization schedule" }),
  ).toBeVisible();
  await page.getByRole("combobox", { name: "Runs per day" }).click();
  await page
    .getByRole("option", { name: "Three times daily", exact: true })
    .click();
  await page.getByLabel("Run 1 time", { exact: true }).fill("08:00");
  await page.getByLabel("Run 2 time", { exact: true }).fill("14:00");
  await page.getByLabel("Run 3 time", { exact: true }).fill("20:00");
  await page
    .getByRole("button", { name: "Save company schedule", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText(
    "Company schedule saved.",
  );
  schedule = await (await context.request.get(url)).json();
  expect(schedule.daily_times.map((t: string) => t.slice(0, 5))).toEqual([
    "08:00",
    "14:00",
    "20:00",
  ]);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.screenshot({
    path: "qa/evidence/admin-ux/company-daily-schedule.png",
    fullPage: true,
  });
  const secondBoard = await board(actor, b.company_id, "greenhouse");
  const repo = (await import("../server/sync/repository")).createSyncRepository(
    workerPool,
  );
  await db.query(
    "update public.company_sync_schedules set next_run_at=clock_timestamp()-interval '1 hour' where company_id=$1",
    [b.company_id],
  );
  expect(await repo.schedule()).toBeGreaterThanOrEqual(1);
  expect(
    (
      await db.query(
        "select count(*)::int n from public.sync_runs where company_id=$1 and trigger_type='scheduled'",
        [b.company_id],
      )
    ).rows[0].n,
  ).toBe(2);
  await repo.schedule();
  expect(
    (
      await db.query(
        "select count(*)::int n from public.sync_runs where company_id=$1",
        [b.company_id],
      )
    ).rows[0].n,
  ).toBe(2);
  const worker = createSyncWorker(workerPool, async () =>
    Response.json({
      jobs: [
        {
          id: 1,
          title: "Engineer",
          first_published: new Date(Date.now() - 3600000).toISOString(),
        },
      ],
      meta: { total: 1 },
    }),
  );
  await worker.start();
  try {
    await worker.tick();
    await expect
      .poll(
        async () =>
          (
            await db.query(
              "select status from public.sync_runs where board_id=$1",
              [b.id],
            )
          ).rows[0].status,
        { timeout: 20000 },
      )
      .toBe("completed");
  } finally {
    await worker.stop();
  }
  expect(
    (
      await db.query("select status from public.sync_runs where board_id=$1", [
        secondBoard.id,
      ])
    ).rows[0].status,
  ).toBe("completed");
  schedule = await (await context.request.get(url)).json();
  expect(new Date(schedule.next_run_at).getTime()).toBeGreaterThan(Date.now());
  expect(
    (
      await db.query(
        "select count(*)::int n from directapply_auth.security_audit_log where event='company.sync_schedule_updated' and target_id=$1",
        [b.company_id],
      )
    ).rows[0].n,
  ).toBe(2);
  // Metrics count unique stored jobs, not repeated source observations, and
  // distinguish terminal failures from partial runs and pending retries.
  const fixtureClient = await db.connect();
  try {
    await fixtureClient.query("begin");
    // Only the disposable test database permits seeding immutable discovery dates.
    await fixtureClient.query("set local session_replication_role = replica");
    await fixtureClient.query(
      "update public.jobs set first_seen_at=now()-interval '24 hours 1 minute' where board_id=$1",
      [b.id],
    );
    await fixtureClient.query(
      "update public.jobs set first_seen_at=now()-interval '23 hours 59 minutes' where board_id=$1",
      [secondBoard.id],
    );
    await fixtureClient.query("commit");
  } catch (error) {
    await fixtureClient.query("rollback");
    throw error;
  } finally {
    fixtureClient.release();
  }
  for (const [status, age] of [
    ["failed", "1 hour"],
    ["failed", "25 hours"],
    ["completed", "25 hours"],
    ["partial", "1 hour"],
    ["cancelled", "1 hour"],
  ]) {
    await db.query(
      "insert into public.sync_runs(board_id,company_id,provider,trigger_type,status,completed_at) values($1,$2,'greenhouse','manual_sync',$3,now()-$4::interval)",
      [b.id, b.company_id, status, age],
    );
  }
  const other = await board(actor);
  await db.query(
    "insert into public.sync_runs(board_id,company_id,provider,trigger_type,status,completed_at) values($1,$2,'lever','manual_sync','failed',now())",
    [other.id, other.company_id],
  );
  const details = "/api/admin/companies/" + b.company_id;
  const metrics = (await (await context.request.get(details)).json()).metrics;
  expect(metrics).toEqual({
    scraped_jobs: 2,
    discovered_24h: 1,
    successful_syncs_24h: 2,
    failed_syncs_24h: 1,
  });
  await page.reload();
  for (const [title, value] of [
    ["Total scraped jobs", "2"],
    ["New jobs · last 24 hr", "1"],
    ["Successful syncs · last 24 hr", "2"],
    ["Failed syncs · last 24 hr", "1"],
  ]) {
    await expect(
      page
        .locator(".cmp-company-metrics .adm-stat")
        .filter({
          has: page.getByRole("heading", { name: title, exact: true }),
        })
        .locator(".adm-stat-value"),
    ).toHaveText(value);
  }
  await page.screenshot({
    path: "qa/evidence/admin-ux/company-scraping-kpis.png",
    fullPage: true,
  });
});
