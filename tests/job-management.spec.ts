import { testOrigin, testDatabasePort } from "./qa-env";
import { selectOption } from "./helpers/select";
import {
  test,
  expect,
  type BrowserContext,
  type APIRequestContext,
} from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { createIngestionService } from "../server/jobs/service";
const origin = testOrigin,
  config = {
    host: "127.0.0.1",
    port: testDatabasePort,
    user: "postgres",
    database: "postgres",
    password: process.env.DIRECTAPPLY_TEST_DB_PASSWORD,
  },
  db = new Pool(config),
  runtime = new Pool({ ...config, options: "-c role=directapply_server" });
test.beforeEach(async () => {
  test.setTimeout(60000);
  await db.query('delete from directapply_auth."rateLimit"');
});
test.afterAll(async () => {
  await runtime.end();
  await db.end();
});
async function account(context: BrowserContext, role = "admin") {
  const email = randomUUID() + "@example.test",
    password = randomUUID() + "Aa1!";
  const response = await context.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: { name: "Management QA", email, password },
  });
  expect(response.status()).toBe(200);
  const { user } = await response.json();
  await db.query(
    'update directapply_auth."user" set role=$1,"emailVerified"=true where id=$2',
    [role, user.id],
  );
  expect(
    (
      await context.request.post("/api/auth/sign-in/email", {
        headers: { origin },
        data: { email, password },
      })
    ).status(),
  ).toBe(200);
  return user.id as string;
}
async function setup(context: BrowserContext) {
  const actor = await account(context),
    response = await post(context.request, "/api/admin/companies", {
      name: "Management " + randomUUID(),
      website_url: "https://" + randomUUID() + ".example.test",
    });
  expect(response.status()).toBe(201);
  return { actor, company: await response.json(), request: context.request };
}
const post = (request: APIRequestContext, path: string, data: unknown) =>
  request.post(path, { headers: { origin }, data });
const manual = (
  company: string,
  title = "Software Engineer " + randomUUID(),
) => ({
  company_id: company,
  input: {
    title,
    description_html:
      "<p>Build reliable products.</p><script>window.__jobXss=true</script>",
    location_raw: "London, UK; Berlin, Germany",
    apply_url: "https://careers.example.test/jobs/" + randomUUID(),
    source_published_at: "2026-01-01T00:00:00Z",
  },
  selections: {},
  visibility_status: "draft",
  internal_notes: "Private management note",
});
async function create(request: APIRequestContext, body: unknown) {
  const response = await post(request, "/api/admin/jobs", body);
  expect(response.status(), await response.text()).toBe(201);
  return response.json();
}
async function action(
  request: APIRequestContext,
  detail: any,
  operation: string,
  extra: Record<string, unknown> = {},
) {
  const response = await post(
    request,
    "/api/admin/jobs/" + detail.job.id + "/actions",
    { expected_version: detail.job.version, action: operation, ...extra },
  );
  expect(response.status(), await response.text()).toBe(200);
  return response.json();
}
async function board(request: APIRequestContext, company: string) {
  let b = await (
    await post(request, "/api/admin/boards", {
      company_id: company,
      board_name: "Management board",
      provider: "greenhouse",
      board_identifier: "preview-management-" + randomUUID(),
      api_region: "global",
      board_url: "",
      is_enabled: true,
    })
  ).json();
  b = (
    await (
      await post(request, "/api/admin/boards/" + b.id + "/test", {
        expected_version: b.version,
      })
    ).json()
  ).board;
  expect(b.connection_status).toBe("connected");
  const imported = await (
    await post(request, "/api/admin/boards/" + b.id + "/import", {
      expected_version: b.version,
    })
  ).json();
  expect(imported.new_jobs).toBe(2);
  return b;
}
test("manual jobs use real identity, safe descriptions, multiple locations, publication eligibility, edits and manual lifecycle", async ({
  context,
}) => {
  const { request, company } = await setup(context),
    input = manual(company.id);
  let detail = await create(request, input);
  const first = detail;
  expect(detail.job).toMatchObject({
    source_provider: "manual",
    board_id: null,
    external_job_id: null,
    visibility_status: "draft",
    source_status: "active",
    is_customer_eligible: false,
  });
  expect(detail.effective.description_html_sanitized).not.toContain("script");
  expect(detail.effective.locations).toHaveLength(2);
  expect(detail.effective.salary_ranges).toEqual([]);
  detail = await action(request, detail, "publish");
  expect(detail.job.is_customer_eligible).toBe(true);
  expect(detail.job.visibility_status).toBe("published");
  detail = await action(request, detail, "hide");
  expect(detail.job.is_customer_eligible).toBe(false);
  detail = await action(request, detail, "restore");
  expect(detail.job.visibility_status).toBe("draft");
  let response = await request.patch("/api/admin/jobs/" + detail.job.id, {
    headers: { origin },
    data: {
      ...input,
      // The form no longer sends notes; saved ones must survive an edit.
      internal_notes: undefined,
      input: { ...input.input, title: "Updated manual position" },
      expected_version: detail.job.version,
    },
  });
  expect(response.status(), await response.text()).toBe(200);
  detail = await response.json();
  expect(detail.job.id).toBe(first.job.id);
  expect(detail.job.first_seen_at).toBe(first.job.first_seen_at);
  expect(detail.effective.title_normalized).toBe("Updated manual position");
  expect(detail.job.internal_notes).toBe("Private management note");
  detail = await action(request, detail, "publish");
  detail = await action(request, detail, "close", { reason: "Vacancy filled" });
  expect(detail.job.source_status).toBe("closed");
  expect(detail.job.is_customer_eligible).toBe(false);
  detail = await action(request, detail, "reopen", {
    reason: "Verified new availability",
  });
  expect(detail.job.source_status).toBe("active");
  expect(detail.activity.map((row: any) => row.action)).toEqual(
    expect.arrayContaining([
      "manual.created",
      "manual.updated",
      "publish",
      "hide",
      "restore",
      "close",
      "reopen",
    ]),
  );
  response = await post(
    request,
    "/api/admin/jobs/" + detail.job.id + "/actions",
    { expected_version: first.job.version, action: "hide" },
  );
  expect(response.status()).toBe(409);
  const source = await (
    await request.get("/api/admin/jobs/" + detail.job.id + "/source")
  ).json();
  expect(source.source_provider).toBe("manual");
  expect(source.accepted_input.board_id).toBeNull();
});
test("publication blocks mandatory issues but permits unclassified roles and missing optional salary; inactive company removes eligibility", async ({
  context,
}) => {
  const { request, company } = await setup(context);
  let detail = await create(request, {
    ...manual(company.id),
    input: {
      title: "Unclassified interstellar role",
      description_html: "<p>Valid work.</p>",
      apply_url: null,
    },
  });
  let response = await post(
    request,
    "/api/admin/jobs/" + detail.job.id + "/actions",
    { expected_version: detail.job.version, action: "publish" },
  );
  expect(response.status()).toBe(409);
  expect((await response.json()).code).toBe("PUBLICATION_BLOCKED");
  response = await post(
    request,
    "/api/admin/jobs/" + detail.job.id + "/overrides",
    {
      expected_version: detail.job.version,
      values: { apply_url: "javascript:evil()" },
      reason: "Verified URL",
    },
  );
  expect(response.status()).toBe(400);
  response = await post(
    request,
    "/api/admin/jobs/" + detail.job.id + "/overrides",
    {
      expected_version: detail.job.version,
      values: { apply_url: "https://careers.example.test/valid" },
      reason: "Verified official destination",
    },
  );
  expect(response.status(), await response.text()).toBe(200);
  detail = await response.json();
  detail = await action(request, detail, "publish");
  expect(detail.effective.normalized_role_id).toBeNull();
  expect(detail.job.is_customer_eligible).toBe(true);
  response = await request.patch("/api/admin/companies/" + company.id, {
    headers: { origin },
    data: { status: "inactive", expected_version: company.version },
  });
  expect(response.status()).toBe(200);
  detail = await (await request.get("/api/admin/jobs/" + detail.job.id)).json();
  expect(detail.job.visibility_status).toBe("published");
  expect(detail.job.is_customer_eligible).toBe(false);
  const stats = await (
    await request.get("/api/admin/jobs/statistics?company_id=" + company.id)
  ).json();
  expect(stats.customer_eligible).toBe(0);
});
test("ATS overrides survive ingestion, show conflicts and preserve unrelated corrections; renormalization preserves observations and raw payloads", async ({
  context,
}) => {
  const { request, company, actor } = await setup(context),
    b = await board(request, company.id);
  const list = await (
      await request.get("/api/admin/jobs?company_id=" + company.id)
    ).json(),
    item = list.items.find((job: any) => job.external_job_id === "1001");
  let detail = await (await request.get("/api/admin/jobs/" + item.id)).json();
  let response = await post(
    request,
    "/api/admin/jobs/" + item.id + "/overrides",
    {
      expected_version: detail.job.version,
      values: {
        title_normalized: "Administrator title",
        workplace_type: "remote",
        apply_url: null,
      },
      reason: "Verified administrator corrections",
    },
  );
  expect(response.status(), await response.text()).toBe(200);
  detail = await response.json();
  expect(detail.effective.title_normalized).toBe("Administrator title");
  expect(detail.effective.apply_url).toBeNull();
  expect(detail.source.title_normalized).toBe("Platform engineer");
  const service = createIngestionService(
    runtime,
    async () => ({ id: actor }),
    randomUUID(),
    async () =>
      Response.json({
        jobs: [
          {
            id: 1001,
            title: "Changed source title",
            location: { name: "Paris" },
            content: "<p>New responsibilities.</p>",
            absolute_url: "https://job-boards.greenhouse.io/qa/jobs/1001",
            updated_at: "2026-12-01T00:00:00Z",
          },
        ],
      }),
  );
  const path = "/api/admin/boards/" + b.id + "/import";
  const run = await (
    await service(
      new Request(origin + path, {
        method: "POST",
        headers: { origin, "Content-Type": "application/json" },
        body: JSON.stringify({ expected_version: b.version }),
      }),
      path,
    )
  ).json();
  expect(run.updated_jobs).toBe(1);
  detail = await (await request.get("/api/admin/jobs/" + item.id)).json();
  expect(detail.effective.title_normalized).toBe("Administrator title");
  expect(detail.source.title_normalized).toBe("Changed source title");
  expect(
    detail.overrides.find(
      (o: any) => o.field_name === "title_normalized" && o.is_active,
    ).needs_review,
  ).toBe(true);
  const titleOverride = detail.overrides.find(
    (o: any) => o.field_name === "title_normalized" && o.is_active,
  );
  response = await post(
    request,
    "/api/admin/jobs/" + item.id + "/overrides/" + titleOverride.id,
    {
      expected_version: detail.job.version,
      action: "accept_source",
      reason: "Accept latest source title",
    },
  );
  expect(response.status(), await response.text()).toBe(200);
  detail = await response.json();
  expect(detail.effective.title_normalized).toBe("Changed source title");
  expect(detail.effective.workplace_type).toBe("remote");
  expect(detail.overrides.filter((o: any) => o.is_active)).toHaveLength(2);
  const before = {
      first: detail.job.first_seen_at,
      last: detail.job.last_seen_at,
    },
    rawBefore = await (
      await request.get("/api/admin/jobs/" + item.id + "/source")
    ).json();
  detail = await action(request, detail, "renormalize");
  expect(detail.job.first_seen_at).toBe(before.first);
  expect(detail.job.last_seen_at).toBe(before.last);
  expect(detail.effective.workplace_type).toBe("remote");
  const rawAfter = await (
    await request.get("/api/admin/jobs/" + item.id + "/source")
  ).json();
  expect(rawAfter.raw_source_data).toEqual(rawBefore.raw_source_data);
  expect(rawAfter.accepted_input).toEqual(rawBefore.accepted_input);
  // Fields we no longer collect can't be corrected either.
  for (const values of [
    { teams_normalized: ["Platform"] },
    { contract_type: "permanent" },
    { working_hours_type: "full_time" },
  ])
    expect(
      (
        await post(request, "/api/admin/jobs/" + item.id + "/overrides", {
          expected_version: detail.job.version,
          values,
          reason: "Removed field",
        })
      ).status(),
    ).toBe(400);
  expect(
    (
      await post(request, "/api/admin/jobs/" + item.id + "/actions", {
        expected_version: detail.job.version,
        action: "close",
        reason: "Try to fabricate closure",
      })
    ).status(),
  ).toBe(409);
});
test("manual duplicate warnings, canonical suppression, reversible three-job groups and activity preserve all source records", async ({
  context,
}) => {
  const { request, company } = await setup(context),
    input = manual(company.id);
  let first = await create(request, input);
  let response = await post(request, "/api/admin/jobs", input);
  expect(response.status()).toBe(200);
  expect((await response.json()).duplicate_warning).toBe(true);
  const second = await create(request, {
      ...input,
      duplicate_reason: "Different vacancy in the same team",
    }),
    third = await create(request, {
      ...input,
      duplicate_reason: "Third distinct source to review",
    });
  expect(second.job.id).not.toBe(first.job.id);
  let candidates = await (
    await request.get("/api/admin/jobs/duplicates?company_id=" + company.id)
  ).json();
  expect(candidates.items.length).toBeGreaterThanOrEqual(2);
  let pair = candidates.items.find(
    (d: any) =>
      [d.job_id, d.candidate_job_id].includes(first.job.id) &&
      [d.job_id, d.candidate_job_id].includes(second.job.id),
  );
  response = await post(request, "/api/admin/jobs/duplicates/" + pair.id, {
    expected_version: pair.version,
    action: "confirm",
    canonical_job_id: first.job.id,
    reason: "Verified same vacancy",
  });
  expect(response.status(), await response.text()).toBe(200);
  let secondary = await (
    await request.get("/api/admin/jobs/" + second.job.id)
  ).json();
  expect(secondary.job.duplicate_suppressed).toBe(true);
  expect(secondary.job.canonical_job_id).toBe(first.job.id);
  expect(
    (
      await post(request, "/api/admin/jobs/" + second.job.id + "/actions", {
        expected_version: secondary.job.version,
        action: "publish",
      })
    ).status(),
  ).toBe(409);
  candidates = await (
    await request.get("/api/admin/jobs/duplicates?company_id=" + company.id)
  ).json();
  const next = candidates.items.find((d: any) =>
    [d.job_id, d.candidate_job_id].includes(third.job.id),
  );
  const canonical = [next.job_id, next.candidate_job_id].includes(first.job.id)
    ? first.job.id
    : second.job.id;
  response = await post(request, "/api/admin/jobs/duplicates/" + next.id, {
    expected_version: next.version,
    action: "confirm",
    canonical_job_id: canonical,
    reason: "Extend verified group",
  });
  expect(response.status(), await response.text()).toBe(200);
  const group = (
    await db.query(
      "select id,canonical_job_id,duplicate_suppressed from public.jobs where company_id=$1",
      [company.id],
    )
  ).rows;
  expect(group.filter((row) => row.duplicate_suppressed)).toHaveLength(2);
  expect(group.filter((row) => !row.duplicate_suppressed)).toHaveLength(1);
  const confirmed = await (
    await request.get(
      "/api/admin/jobs/duplicates?company_id=" +
        company.id +
        "&status=confirmed",
    )
  ).json();
  pair = confirmed.items.find((d: any) => d.id === pair.id);
  response = await post(request, "/api/admin/jobs/duplicates/" + pair.id, {
    expected_version: pair.version,
    action: "reopen",
    reason: "Reverse mistaken first decision",
  });
  expect(response.status(), await response.text()).toBe(200);
  first = await (await request.get("/api/admin/jobs/" + first.job.id)).json();
  expect(first.job.id).toBeTruthy();
  expect(
    (
      await db.query(
        "select count(*)::int n from public.jobs where company_id=$1",
        [company.id],
      )
    ).rows[0].n,
  ).toBe(3);
});
test("bounded bulk operations report partial success, review dismissal cannot bypass blockers, and unauthorized operations fail", async ({
  context,
  browser,
}) => {
  const { request, company } = await setup(context),
    good = await create(request, manual(company.id)),
    bad = await create(request, {
      ...manual(company.id),
      input: {
        title: "Missing application",
        description_html: "<p>Valid description.</p>",
      },
    });
  let response = await post(request, "/api/admin/jobs/bulk", {
    jobs: [good, bad].map((item) => ({
      id: item.job.id,
      expected_version: item.job.version,
    })),
    action: "publish",
    reason: "Review completed for selected records",
  });
  expect(response.status(), await response.text()).toBe(200);
  const bulk = await response.json();
  expect(bulk).toMatchObject({ requested: 2, succeeded: 1, failed: 1 });
  expect(bulk.results.find((item: any) => !item.success).code).toBe(
    "PUBLICATION_BLOCKED",
  );
  response = await post(request, "/api/admin/jobs/bulk", {
    jobs: Array(51).fill({
      id: good.job.id,
      expected_version: good.job.version,
    }),
    action: "hide",
    reason: "Over limit",
  });
  expect(response.status()).toBe(400);
  const issue = bad.issues.find((item: any) => item.severity === "blocking");
  response = await post(
    request,
    "/api/admin/jobs/" + bad.job.id + "/reviews/" + issue.id,
    {
      expected_version: bad.job.version,
      action: "dismiss",
      reason: "Try to bypass mandatory URL",
    },
  );
  expect(response.status()).toBe(409);
  expect(
    (
      await post(request, "/api/admin/jobs/" + bad.job.id + "/overrides", {
        expected_version: bad.job.version,
        values: { first_seen_at: "2020-01-01" },
        reason: "Forbidden modification",
      })
    ).status(),
  ).toBe(400);
  const anonymous = await browser.newContext({ baseURL: origin }),
    customer = await browser.newContext({ baseURL: origin });
  try {
    await account(customer, "user");
    for (const ctx of [anonymous, customer]) {
      for (const path of [
        "/api/admin/jobs",
        "/api/admin/jobs/" + good.job.id,
        "/api/admin/jobs/" + good.job.id + "/source",
        "/api/admin/jobs/duplicates",
      ])
        expect((await ctx.request.get(path)).status()).toBe(
          ctx === anonymous ? 401 : 403,
        );
      expect(
        (
          await post(ctx.request, "/api/admin/jobs", manual(company.id))
        ).status(),
      ).toBe(ctx === anonymous ? 401 : 403);
      expect(
        (
          await post(
            ctx.request,
            "/api/admin/jobs/" + good.job.id + "/actions",
            { expected_version: good.job.version, action: "publish" },
          )
        ).status(),
      ).toBe(ctx === anonymous ? 401 : 403);
    }
  } finally {
    await anonymous.close();
    await customer.close();
  }
  const all = await (
    await request.get(
      "/api/admin/jobs?company_id=" +
        company.id +
        "&provider=manual&source_status=active&sort=title",
    )
  ).json();
  expect(all.total).toBe(2);
  expect(JSON.stringify(all.items)).not.toMatch(
    /Private management note|raw_source_data|description_html_sanitized/,
  );
});

test("effective search, combined filters, review decisions and manual edit duplicate warnings remain consistent", async ({
  context,
  page,
}, info) => {
  const { request, company } = await setup(context),
    input = manual(company.id, "Unclassified Flux Coordinator"),
    first = await create(request, {
      ...input,
      selections: {
        title_normalized: "Effective Needle Coordinator",
        workplace_type: "remote",
      },
    }),
    secondInput = manual(company.id, "Different vacancy"),
    second = await create(request, secondInput);
  const list = async (extra: Record<string, string>) =>
    await (
      await request.get(
        "/api/admin/jobs?" +
          new URLSearchParams({ company_id: company.id, ...extra }),
      )
    ).json();
  for (const q of [
    "Effective Needle",
    "Unclassified Flux",
    "reliable products",
    first.job.id,
    "London",
  ])
    expect((await list({ q })).items.map((job: any) => job.id)).toContain(
      first.job.id,
    );
  expect(
    (
      await list({
        q: "Needle",
        provider: "manual",
        country: "GB",
        city: "London",
        workplace_type: "remote",
        has_overrides: "true",
        missing: "salary",
        source_published_from: "2025-12-31",
        source_published_to: "2026-01-02",
        sort: "title",
        page_size: "100",
      })
    ).total,
  ).toBe(1);
  expect((await list({ country: "DE", city: "London" })).total).toBe(0);
  for (const invalid of [
    "source_published_from=not-a-date",
    "page_size=200",
    "sort=constructor",
    "q=x&q=y",
  ])
    expect((await request.get("/api/admin/jobs?" + invalid)).status()).toBe(
      400,
    );
  let response = await request.patch("/api/admin/jobs/" + second.job.id, {
    headers: { origin },
    data: { ...input, expected_version: second.job.version },
  });
  expect(response.status()).toBe(200);
  expect((await response.json()).duplicate_warning).toBe(true);
  expect(
    (await (await request.get("/api/admin/jobs/" + second.job.id)).json()).job
      .title_original,
  ).toBe(secondInput.input.title);
  let detail = first;
  const warning = detail.issues.find(
    (issue: any) => issue.issue_key === "role",
  );
  expect(warning).toBeTruthy();
  response = await post(
    request,
    "/api/admin/jobs/" + first.job.id + "/reviews/" + warning.id,
    {
      expected_version: detail.job.version,
      action: "dismiss",
      reason:
        "Verified specialist vacancy intentionally outside current taxonomy",
    },
  );
  expect(response.status(), await response.text()).toBe(200);
  detail = await response.json();
  detail = await action(request, detail, "renormalize");
  expect(
    detail.issues.find((issue: any) => issue.id === warning.id).status,
  ).toBe("dismissed");
  await page.goto("/admin/jobs/review?company_id=" + company.id);
  await page
    .getByRole("columnheader", { name: "Data quality", exact: true })
    .scrollIntoViewIfNeeded();
  await expect(
    page.getByRole("columnheader", { name: "Data quality", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Data Quality Review", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("quality-review.png"),
    fullPage: true,
  });

  await page
    .locator('a[href="/admin/jobs/' + first.job.id + '"]')
    .first()
    .click();
  await page.getByRole("tab", { name: "Normalization", exact: true }).click();
  await expect(page.getByText("rule version", { exact: true })).toBeVisible();
});

test("concurrent manual submissions and versioned actions prevent duplicate creation and lost updates; audit history is immutable", async ({
  context,
}) => {
  const { request, company } = await setup(context),
    input = manual(company.id),
    responses = await Promise.all([
      post(request, "/api/admin/jobs", input),
      post(request, "/api/admin/jobs", input),
    ]);
  expect(responses.map((response) => response.status()).sort()).toEqual([
    200, 201,
  ]);
  const detail = await responses
      .find((response) => response.status() === 201)!
      .json(),
    operations = await Promise.all(
      ["hide", "publish"].map((operation) =>
        post(request, "/api/admin/jobs/" + detail.job.id + "/actions", {
          expected_version: detail.job.version,
          action: operation,
          reason: "Concurrent controlled action",
        }),
      ),
    );
  expect(operations.map((response) => response.status()).sort()).toEqual([
    200, 409,
  ]);
  for (const statement of [
    "update public.job_activity_logs set reason='tampered' where job_id=$1",
    "delete from public.job_activity_logs where job_id=$1",
  ])
    await expect(
      runtime.query(statement, [detail.job.id]),
    ).rejects.toMatchObject({ code: "42501" });
  for (const path of [
    "/api/admin/jobs/" + detail.job.id + "/actions",
    "/api/admin/jobs/bulk",
  ])
    expect(
      (
        await request.post(path, {
          headers: { origin: "https://untrusted.example" },
          data: {},
        })
      ).status(),
    ).toBe(403);
  const history = await request.get(
    "/api/admin/jobs/" + detail.job.id + "/overrides?page=1",
  );
  expect(history.status()).toBe(200);
  expect(Array.isArray((await history.json()).items)).toBe(true);
});

test("manual creation, editing, publishing and lifecycle work in the browser with only the 14 useful fields", async ({
  context,
  page,
}, info) => {
  const { company } = await setup(context);
  await page.goto("/admin/jobs/new?company_id=" + company.id);
  // Company is a search box and a choice; the other 13 fields are one each.
  await expect(page.locator("form.job-editor .job-field-grid > *")).toHaveCount(
    12,
  );
  for (const removed of [
    "Original job title",
    "Internal notes",
    "Working hours",
    "Contract type",
    "Teams",
    "Departments",
  ])
    await expect(page.getByLabel(removed, { exact: true })).toHaveCount(0);
  await page
    .getByLabel("Job title", { exact: true })
    .fill("Verified Manual Engineer");
  await page
    .getByRole("button", { name: "Save and Publish", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "Fill these in before publishing: job description, apply link, location, workplace type, role.",
  );
  await page
    .getByLabel("Location", { exact: true })
    .fill("London, UK; Berlin, Germany");
  await page
    .getByLabel("Job description", { exact: true })
    .fill("<p>Build safe products.</p><script>window.__jobXss=true</script>");
  await page
    .getByLabel("Apply link", { exact: true })
    .fill("https://careers.example.test/browser-" + randomUUID());
  await selectOption(
    page.getByLabel("Workplace type", { exact: true }),
    "hybrid",
  );
  await selectOption(
    page.getByLabel("Role", { exact: true }),
    "software-engineer",
  );
  await selectOption(
    page.getByLabel("Employment type", { exact: true }),
    "full_time",
  );
  await selectOption(page.getByLabel("Seniority", { exact: true }), "senior");
  await page.getByLabel("Minimum salary", { exact: true }).fill("50000");
  await page.getByLabel("Maximum salary", { exact: true }).fill("70000");
  await page.getByLabel("Currency", { exact: true }).fill("gbp");
  // The message goes away once the form is being filled in.
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: info.outputPath("manual-form.png"),
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Save as Draft", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Verified Manual Engineer", level: 1 }),
  ).toBeVisible();
  const id = page.url().split("/").pop()!;
  const saved = await (
    await context.request.get("/api/admin/jobs/" + id)
  ).json();
  expect(saved.effective).toMatchObject({
    normalized_role_id: "software-engineer",
    workplace_type: "hybrid",
    employment_type: "full_time",
    seniority_level: "senior",
    salary_ranges: [
      { min: 50000, max: 70000, currency: "GBP", period: "annual" },
    ],
  });
  expect(saved.effective.job_category_id).not.toBe("unclassified");
  expect(saved.effective.locations).toHaveLength(2);
  await page.getByRole("tab", { name: "Description", exact: true }).click();
  await expect(
    page
      .locator(".job-description")
      .getByText("Build safe products.", { exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => Boolean((window as any).__jobXss))).toBe(
    false,
  );
  await page.getByRole("link", { name: "Edit Job", exact: true }).click();
  await expect(page.getByLabel("Job title", { exact: true })).toHaveValue(
    "Verified Manual Engineer",
  );
  await expect(page.getByLabel("Minimum salary", { exact: true })).toHaveValue(
    "50000",
  );
  await page
    .getByLabel("Job title", { exact: true })
    .fill("Updated Verified Manual Engineer");
  await page
    .getByRole("button", { name: "Save as Draft", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Updated Verified Manual Engineer",
      level: 1,
    }),
  ).toBeVisible();
  async function confirm(name: string, why: string) {
    await page.getByRole("button", { name, exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Reason", { exact: true }).fill(why);
    await dialog.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(dialog).toHaveCount(0);
  }
  await confirm("Publish Job", "Verified official vacancy");
  await expect(
    page.getByText("Customer eligible", { exact: true }),
  ).toBeVisible();
  await confirm("Close Manual Job", "The vacancy has been filled");
  await expect(
    page.getByRole("button", { name: "Reopen Manual Job" }),
  ).toBeVisible();
  await confirm("Reopen Manual Job", "Verified current availability");
  await page
    .getByRole("tab", { name: "Activity History", exact: true })
    .click();
  await expect(page.getByText("manual.created", { exact: true })).toBeVisible();
  await expect(page.getByText("manual.updated", { exact: true })).toBeVisible();
  await expect(page.getByText("close", { exact: true })).toBeVisible();
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(
        () =>
          page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        { message: "Layout fits after the sidebar transition settles" },
      )
      .toBe(true);
  }
  await page.screenshot({
    path: info.outputPath("manual-job-details-320.png"),
    fullPage: true,
  });
  await page.goto("/admin/jobs?company_id=" + company.id);
  await expect(page.getByRole("region", { name: "Stored jobs" })).toContainText(
    "Updated Verified Manual Engineer",
  );
  expect(
    (await (await context.request.get("/api/admin/jobs/" + id)).json()).job.id,
  ).toBe(id);
});

test("imported job corrections persist through reimport and visibility actions in the browser", async ({
  context,
  page,
}, info) => {
  const { request, company } = await setup(context),
    b = await board(request, company.id),
    configuration = await (
      await request.get("/api/admin/normalization/configuration")
    ).json(),
    role = configuration.snapshot.roles.find(
      (role: any) => role.name === "Software Engineer",
    );
  await page.goto("/admin/jobs?company_id=" + company.id);
  await page
    .getByLabel("Search title or company", { exact: true })
    .fill("Platform");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page
    .getByRole("link", { name: "Platform engineer", exact: true })
    .click();
  const id = page.url().split("/").pop();
  await page.getByRole("tab", { name: "Source Data", exact: true }).click();
  await page.getByRole("button", { name: "View private source JSON" }).click();
  await expect(page.getByLabel("Private source JSON")).toContainText("1001");
  await page.getByRole("link", { name: "Edit Job", exact: true }).click();
  await page
    .getByLabel("Effective job title", { exact: true })
    .fill("Reviewed Platform Engineer");
  await selectOption(
    page.getByLabel("Normalized role", { exact: true }),
    role.id,
  );
  await page
    .getByLabel("Correction reason", { exact: true })
    .fill("Verified engineering classification");
  await page
    .getByRole("button", { name: "Save corrections", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Reviewed Platform Engineer", level: 1 }),
  ).toBeVisible();
  const run = await (
    await post(request, "/api/admin/boards/" + b.id + "/import", {
      expected_version: b.version,
    })
  ).json();
  expect(run.unchanged_jobs).toBe(2);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Reviewed Platform Engineer", level: 1 }),
  ).toBeVisible();
  async function confirm(name: string) {
    await page.getByRole("button", { name, exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByLabel("Reason", { exact: true })
      .fill("Verified administrator action");
    await dialog.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(dialog).toHaveCount(0);
  }
  await confirm("Publish Job");
  await expect(
    page.getByText("Customer eligible", { exact: true }),
  ).toBeVisible();
  await confirm("Hide Job");
  await expect(
    page.getByRole("button", { name: "Restore to Draft" }),
  ).toBeVisible();
  await confirm("Restore to Draft");
  await page
    .getByRole("tab", { name: "Administrator Overrides", exact: true })
    .click();
  await expect(
    page
      .getByText("Verified engineering classification", { exact: false })
      .first(),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("imported-overrides.png"),
    fullPage: true,
  });
  const detail = await (await request.get("/api/admin/jobs/" + id)).json();
  expect(detail.effective.normalized_role_id).toBe(role.id);
  expect(detail.job.visibility_status).toBe("draft");
});

test("duplicate comparison and reversible canonical review work in the browser", async ({
  context,
  page,
}) => {
  const { request, company } = await setup(context),
    input = manual(company.id, "QA Duplicate vacancy"),
    first = await create(request, input),
    second = await create(request, {
      ...input,
      duplicate_reason: "Separate controlled review record",
    });
  await page.goto("/admin/jobs/duplicates?company_id=" + company.id);
  await page
    .getByRole("button", { name: "Compare jobs", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("region", { name: "Duplicate comparison", exact: true }),
  ).toBeVisible();
  await selectOption(
    page.getByLabel("Canonical job", { exact: true }),
    first.job.id,
  );
  await page
    .getByRole("button", { name: "Confirm Duplicate", exact: true })
    .click();
  let dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Reason", { exact: true })
    .fill("Verified same vacancy");
  await dialog.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(
    (await (await request.get("/api/admin/jobs/" + second.job.id)).json()).job
      .duplicate_suppressed,
  ).toBe(true);
  await selectOption(
    page.getByLabel("Review status", { exact: true }),
    "confirmed",
  );
  await page
    .getByRole("button", { name: "Apply filters", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Compare jobs", exact: true })
    .first()
    .click();
  await page
    .getByRole("button", { name: "Reopen Review", exact: true })
    .click();
  dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Reason", { exact: true })
    .fill("Reverse mistaken comparison");
  await dialog.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(
    (await (await request.get("/api/admin/jobs/" + second.job.id)).json()).job
      .duplicate_suppressed,
  ).toBe(false);
});

test("rolling 24-hour discovery KPI counts unique first discoveries and reaches the dashboard", async ({
  context,
  page,
}) => {
  const { request, company } = await setup(context);
  const records = [];
  for (let i = 0; i < 4; i++)
    records.push(
      await create(request, manual(company.id, "KPI Software Engineer " + i)),
    );
  const client = await db.connect();
  try {
    await client.query("begin");
    // Backdate isolated fixtures to simulate earlier discoveries; production identity stays immutable.
    await client.query("set local session_replication_role = replica");
    await client.query(
      "update public.jobs set first_seen_at=now()-interval '23 hours 59 minutes' where id=$1",
      [records[1].job.id],
    );
    await client.query(
      "update public.jobs set first_seen_at=now()-interval '24 hours 1 minute',last_seen_at=now() where id=$1",
      [records[2].job.id],
    );
    await client.query(
      "update public.jobs set first_seen_at=now()-interval '48 hours',last_seen_at=now() where id=$1",
      [records[3].job.id],
    );
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
  const scoped = await (
    await request.get("/api/admin/jobs?company_id=" + company.id)
  ).json();
  expect(scoped.summary.discovered_24h).toBe(2);
  expect(scoped.summary.total).toBe(4);
  // Editing or seeing an older job again does not turn it into a new discovery.
  await action(request, records[2], "notes", {
    internal_notes: "Reviewed again today",
  });
  expect(
    (
      await (
        await request.get("/api/admin/jobs?company_id=" + company.id)
      ).json()
    ).summary.discovered_24h,
  ).toBe(2);
  const dashboard = await (await request.get("/api/admin/dashboard")).json();
  const expected = (
    await db.query(
      "select count(*)::int n from public.jobs where first_seen_at>=now()-interval '24 hours' and first_seen_at<=now()",
    )
  ).rows[0].n;
  expect(dashboard.jobs.discovered_24h).toBe(expected);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/admin/dashboard");
  const card = page.locator(".adm-stat").filter({
    has: page.getByRole("link", {
      name: "View explored jobs",
      exact: true,
    }),
  });
  await expect(card.locator(".adm-stat-value")).toHaveText(
    expected.toLocaleString(),
  );
  await expect(page.locator(".adm-dashboard-metrics > .adm-stat")).toHaveCount(
    5,
  );
  await card
    .getByRole("button", {
      name: "About Found · 24h",
      exact: true,
    })
    .focus();
  await expect(
    page
      .locator('[data-slot="tooltip-content"]')
      .filter({ hasText: /Unique jobs first discovered/ }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page
      .locator('[data-slot="tooltip-content"]')
      .filter({ hasText: /Unique jobs first discovered/ }),
  ).toBeHidden();
  expect(
    await card
      .locator(".adm-info-icon > circle")
      .evaluate((e) => getComputedStyle(e).fill),
  ).toBe("rgb(146, 153, 159)");
  await page
    .getByRole("link", { name: "View explored jobs", exact: true })
    .focus();
  await page.screenshot({
    path: "qa/evidence/admin-ux/dashboard-24h.png",
    fullPage: true,
  });
});
