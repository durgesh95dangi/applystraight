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
import { seedNormalization } from "../server/normalization/seed-db";
import type {
  NormalizationConfiguration,
  NormalizationBatch,
} from "../src/shared/normalization";
const origin = testOrigin,
  base = "/api/admin/normalization";
const db = new Pool({
  host: "127.0.0.1",
  port: testDatabasePort,
  user: "postgres",
  database: "postgres",
  password: process.env.DIRECTAPPLY_TEST_DB_PASSWORD,
});
test.beforeEach(async () => {
  await db.query('delete from directapply_auth."rateLimit"');
});
test.afterAll(async () => {
  await db.end();
});
async function account(context: BrowserContext, role = "admin") {
  const email = randomUUID() + "@example.test",
    password = randomUUID() + "Aa1!";
  const response = await context.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: { name: "Normalization QA", email, password },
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
  return { id: user.id as string, email, password };
}
const get = async (request: APIRequestContext) =>
  (await (
    await request.get(base + "/configuration")
  ).json()) as NormalizationConfiguration;
const post = (request: APIRequestContext, path: string, data: unknown) =>
  request.post(base + path, { headers: { origin }, data });
test("configuration migrations, immutable snapshots, idempotent seeds and atomic version races preserve auth and administrator edits", async ({
  context,
}) => {
  const actor = await account(context),
    request = context.request,
    before = await get(request),
    id = "qa-category-" + randomUUID();
  expect(before.snapshot.categories.length).toBeGreaterThanOrEqual(20);
  expect(before.snapshot.roles.length).toBeGreaterThan(70);
  const writes = await Promise.all([
    post(request, "/categories", {
      id,
      name: "QA Category A",
      expected_version: before.snapshot.version,
    }),
    post(request, "/categories", {
      id: id + "b",
      name: "QA Category B",
      expected_version: before.snapshot.version,
    }),
  ]);
  expect(writes.map((response) => response.status()).sort()).toEqual([
    201, 409,
  ]);
  const created = await writes
      .find((response) => response.status() === 201)!
      .json(),
    current = await get(request);
  expect(current.snapshot.version).toBe(before.snapshot.version + 1);
  expect(
    (
      await db.query(
        'select role,"emailVerified" from directapply_auth."user" where id=$1',
        [actor.id],
      )
    ).rows[0],
  ).toEqual({ role: "admin", emailVerified: true });
  const old = await (
    await request.get(base + "/versions/" + before.snapshot.version)
  ).json();
  expect(old).toEqual(before.snapshot);
  const edited = await request.patch(
    base + "/categories/" + created.record.id,
    {
      headers: { origin },
      data: {
        name: "Administrator custom label",
        expected_version: current.snapshot.version,
      },
    },
  );
  expect(edited.status()).toBe(200);
  const retained = await get(request),
    client = await db.connect();
  try {
    await client.query("begin");
    await seedNormalization(client);
    await seedNormalization(client);
    await client.query("commit");
  } finally {
    client.release();
  }
  expect((await get(request)).snapshot).toEqual(retained.snapshot);
  const invalid = await post(request, "/roles", {
    id: "bad-role-" + randomUUID(),
    name: "Bad role",
    role_family: "QA",
    category_id: "missing-category",
    expected_version: retained.snapshot.version,
  });
  expect(invalid.status()).toBe(400);
  expect((await get(request)).snapshot.version).toBe(retained.snapshot.version);
  const runtime = new Pool({
    host: "127.0.0.1",
    port: testDatabasePort,
    user: "postgres",
    database: "postgres",
    password: process.env.DIRECTAPPLY_TEST_DB_PASSWORD,
    options: "-c role=directapply_server",
  });
  try {
    await expect(
      runtime.query(
        "update public.normalization_rule_versions set configuration_snapshot='{}'",
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      runtime.query("delete from public.normalization_rules"),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      runtime.query("update public.job_categories set name='unauthorized'"),
    ).rejects.toMatchObject({ code: "42501" });
  } finally {
    await runtime.end();
  }
  for (const table of [
    "job_categories",
    "job_roles",
    "normalization_rules",
    "normalization_rule_versions",
  ])
    expect(
      (
        await db.query(
          "select relrowsecurity from pg_class where oid=$1::regclass",
          ["public." + table],
        )
      ).rows[0].relrowsecurity,
    ).toBe(true);
  expect(
    (
      await db.query(
        "select count(*)::int total from directapply_auth.security_audit_log where actor_id=$1 and event='normalization.categories_changed'",
        [actor.id],
      )
    ).rows[0].total,
  ).toBe(2);
});
test("rule edits, disabled aliases, duplicates and pinned historical versions remain atomic", async ({
  context,
}) => {
  await account(context);
  const request = context.request,
    configuration = await get(request),
    pattern = "Unmapped specialty " + randomUUID();
  const payload = {
    name: "Lifecycle alias",
    category: "role",
    match_type: "phrase",
    input_pattern: pattern,
    normalized_output: { value: "ux-designer" },
    priority: 850,
    is_enabled: true,
    expected_version: configuration.snapshot.version,
  };
  const tested = await post(request, "/rules/test", {
    rule: { ...payload, id: "proposed" },
    input: pattern,
    expected_version: configuration.snapshot.version,
  });
  expect(tested.status()).toBe(200);
  expect((await tested.json()).matched).toBe(true);
  const created = await post(request, "/rules", payload);
  expect(created.status()).toBe(201);
  const saved = await created.json();
  const firstVersion = saved.snapshot.version;
  const normalized = await post(request, "/playground", {
    input: { title: pattern },
  });
  expect((await normalized.json()).jobs[0].normalized_role).toBe("UX Designer");
  const disabled = await request.patch(base + "/rules/" + saved.record.id, {
    headers: { origin },
    data: { is_enabled: false, priority: 860, expected_version: firstVersion },
  });
  expect(disabled.status()).toBe(200);
  expect(
    (
      await (
        await post(request, "/playground", { input: { title: pattern } })
      ).json()
    ).jobs[0].normalized_role,
  ).toBeNull();
  const historical = await post(request, "/playground", {
    version: firstVersion,
    input: { title: pattern },
  });
  expect((await historical.json()).jobs[0].normalized_role).toBe("UX Designer");
  const current = await get(request);
  expect(
    (
      await post(request, "/rules", {
        ...payload,
        expected_version: current.snapshot.version,
      })
    ).status(),
  ).toBe(409);
  expect(
    (
      await post(request, "/rules", {
        ...payload,
        input_pattern: "Senior UX Designer",
        normalized_output: { value: "product-manager" },
        priority: 120,
        expected_version: current.snapshot.version,
      })
    ).status(),
  ).toBe(409);
  expect((await get(request)).snapshot.version).toBe(current.snapshot.version);
});

test("protected APIs validate rule outputs, regex, origins, sizes, historical versions and private data", async ({
  context,
  browser,
}) => {
  const anonymous = await browser.newContext({ baseURL: origin }),
    customer = await browser.newContext({ baseURL: origin });
  try {
    await account(customer, "user");
    for (const client of [anonymous.request, customer.request])
      for (const [method, path, data] of [
        ["GET", "/configuration", undefined],
        ["POST", "/rules", {}],
        ["POST", "/playground", { input: { title: "Untrusted" } }],
        ["POST", "/extractions/" + randomUUID(), {}],
      ] as const) {
        const response = await client.fetch(base + path, {
          method,
          headers: { origin },
          ...(data ? { data } : {}),
        });
        expect(response.status()).toBe(
          client === anonymous.request ? 401 : 403,
        );
      }
    await account(context);
    const request = context.request,
      configuration = await get(request),
      rule = {
        id: "proposed",
        name: "Unsafe regex",
        category: "role",
        match_type: "regex",
        input_pattern: "(a+)+$",
        normalized_output: { value: "software-engineer" },
        priority: 900,
        is_enabled: true,
      };
    expect(
      (
        await post(request, "/rules/test", {
          rule,
          input: "aaa",
          expected_version: configuration.snapshot.version,
        })
      ).status(),
    ).toBe(400);
    expect(
      (
        await post(request, "/rules", {
          ...rule,
          id: undefined,
          expected_version: configuration.snapshot.version,
        })
      ).status(),
    ).toBe(400);
    expect(
      (
        await post(request, "/rules", {
          ...rule,
          id: undefined,
          input_pattern: "specific operator",
          normalized_output: { value: "nonexistent-role" },
          match_type: "phrase",
          expected_version: configuration.snapshot.version,
        })
      ).status(),
    ).toBe(400);
    expect(
      (
        await request.post(base + "/playground", {
          headers: { origin: "https://evil.test" },
          data: { input: { title: "Engineer" } },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await post(request, "/playground", {
          input: {
            title: "Engineer",
            raw_source_data: { secret: "never accepted" },
          },
        })
      ).status(),
    ).toBe(400);
    expect(
      (
        await post(request, "/playground", {
          input: { title: "x".repeat(200000) },
        })
      ).status(),
    ).toBe(413);
    const response = await post(request, "/playground", {
      input: {
        title: "Sr. UX Designer",
        location_raw: "Remote — India only",
        department: "Eng",
        description_html:
          '<h2>Safe</h2><script>window.__normXss=true</script><p onmouseover="evil()">Useful</p>',
        apply_url: "javascript:evil()",
        source_updated_at: "2026-01-01T00:00:00Z",
      },
    });
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toBe("no-store");
    const result = (await response.json()) as NormalizationBatch;
    expect(result.jobs[0]).toMatchObject({
      normalized_role: "UX Designer",
      seniority_level: "senior",
      remote_eligibility: "country_restricted",
      remote_eligible_countries: ["IN"],
      validation_mode: "playground",
      source_published_at: null,
      apply_url: null,
    });
    expect(JSON.stringify(result)).not.toMatch(
      /<script|onmouseover|raw_source_data|source_metadata/,
    );
    const history = await post(request, "/playground", {
      version: configuration.snapshot.version,
      input: { title: "Sr. UX Designer" },
    });
    expect((await history.json()).version).toBe(
      configuration.snapshot.engine_version +
        ":" +
        configuration.snapshot.version,
    );
    expect((await request.get(base + "/versions/999999999")).status()).toBe(
      404,
    );
  } finally {
    await anonymous.close();
    await customer.close();
  }
});
test("administrator edits and tests rules, normalizes Greenhouse rows without refetching, then reviews and reclassifies a temporary unknown job", async ({
  context,
  page,
}, info) => {
  page.setDefaultTimeout(15000);
  await account(context);
  const request = context.request,
    marker = randomUUID();
  const identifier = "preview-normalization-" + marker,
    unknownTitle = "Operations lead " + identifier;
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/admin/normalization");
  await expect(
    page.getByRole("heading", {
      name: "Current normalization version",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Overview", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(
    page.getByRole("tab", { name: "Job Categories and Roles", exact: true }),
  ).toBeFocused();
  await page
    .getByRole("tab", { name: "Job Categories and Roles", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Job categories", exact: true }),
  ).toBeVisible();
  const categories = page.locator(".adm-section").filter({
    has: page.getByRole("heading", { name: "Job categories", exact: true }),
  });
  const categoryId = "qa-ui-" + marker,
    roleId = "qa-ui-role-" + marker;
  await categories.getByLabel("Stable ID", { exact: true }).fill(categoryId);
  await categories
    .getByLabel("Name", { exact: true })
    .fill("QA category " + marker);
  await categories
    .getByRole("button", { name: "Add category", exact: true })
    .click();
  await expect
    .poll(async () =>
      (await get(request)).snapshot.categories.some(
        (category) => category.id === categoryId,
      ),
    )
    .toBe(true);
  const rolePanel = page.locator(".adm-section").filter({
    has: page.getByRole("heading", {
      name: "Role families and roles",
      exact: true,
    }),
  });
  await rolePanel.getByLabel("Stable ID", { exact: true }).fill(roleId);
  await rolePanel.getByLabel("Name", { exact: true }).fill("QA role " + marker);
  await selectOption(
    rolePanel.getByRole("combobox", { name: /^Category/ }),
    categoryId,
  );
  await rolePanel.getByLabel("Role family", { exact: true }).fill("QA family");
  await rolePanel
    .getByRole("button", { name: "Add role", exact: true })
    .click();
  await expect(
    rolePanel.getByRole("button", {
      name: "Edit QA role " + marker,
      exact: true,
    }),
  ).toBeVisible();
  await rolePanel
    .getByRole("button", { name: "Edit QA role " + marker, exact: true })
    .click();
  await selectOption(
    rolePanel
      .locator('[data-slot="select-trigger"]')
      .filter({ hasText: /Enabled|Disabled/ }),
    "false",
  );
  await rolePanel
    .getByRole("button", { name: "Save taxonomy changes", exact: true })
    .click();
  await expect
    .poll(
      async () =>
        (await get(request)).snapshot.roles.find((role) => role.id === roleId)
          ?.is_enabled,
    )
    .toBe(false);
  await page
    .getByRole("tab", { name: "Normalization Playground", exact: true })
    .click();
  await page
    .getByLabel("Original job title", { exact: true })
    .fill("Sr. UX Designer");
  await page.getByLabel("Raw location", { exact: true }).fill("Bangalore, IN");
  await page
    .getByLabel("Job description", { exact: true })
    .fill(
      "<p>Meaningful responsibilities.</p><script>window.__normXss=true</script>",
    );
  await page
    .getByRole("button", { name: "Run Normalization", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Normalized jobs preview" }),
  ).toContainText("Senior UX Designer");
  await page
    .getByRole("region", { name: "Normalized jobs preview" })
    .getByRole("button", { name: "Sr. UX Designer", exact: true })
    .click();
  await expect(
    page.getByText("Meaningful responsibilities.", { exact: true }),
  ).toBeVisible();
  const organizationResponse = await request.post("/api/admin/companies", {
    headers: { origin },
    data: {
      name: "Normalization integration " + marker,
      website_url: `https://${marker}.example.com`,
    },
  });
  expect(organizationResponse.status()).toBe(201);
  const organization = await organizationResponse.json();
  let board = await (
    await request.post("/api/admin/boards", {
      headers: { origin },
      data: {
        company_id: organization.id,
        board_name: "Normalization board",
        provider: "greenhouse",
        board_identifier: identifier,
        api_region: "global",
        board_url: "",
        is_enabled: true,
      },
    })
  ).json();
  board = (
    await (
      await request.post(`/api/admin/boards/${board.id}/test`, {
        headers: { origin },
        data: { expected_version: board.version },
      })
    ).json()
  ).board;
  let extractionRequests = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/extract")) extractionRequests++;
  });
  await page.goto(`/admin/companies/${organization.id}?tab=ats`);
  await page
    .getByRole("button", {
      name: "Actions for Normalization board",
      exact: true,
    })
    .click();
  await page.getByRole("menuitem", { name: "Fetch Jobs", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: "Extraction completed", exact: true }),
  ).toBeVisible();
  const extractionResponse = await request.get(
    "/api/admin/normalization/configuration",
  );
  expect(extractionResponse.status()).toBe(200);
  await dialog
    .getByRole("button", { name: "Normalize Jobs", exact: true })
    .click();
  const preview = dialog.getByRole("region", {
    name: "Normalized jobs preview",
  });
  await expect(preview).toContainText("2 processed");
  await preview
    .getByRole("button", { name: "Review unclassified jobs", exact: true })
    .click();
  await expect(preview).toContainText(unknownTitle);
  await preview
    .getByRole("button", { name: unknownTitle, exact: true })
    .click();
  await expect(
    preview.getByRole("heading", { name: unknownTitle, exact: true }),
  ).toBeVisible();
  const before = await get(request);
  const pattern = unknownTitle;
  await dialog
    .getByRole("button", { name: "Close preview", exact: true })
    .click();
  const mobile = page.viewportSize()!.width < 768;
  if (mobile)
    await page
      .getByRole("button", { name: "Open navigation", exact: true })
      .click();
  await page
    .getByRole("navigation", {
      name: mobile ? "Mobile admin navigation" : "Admin navigation",
      exact: true,
    })
    .getByRole("link", { name: "Normalization", exact: true })
    .click();
  await page.getByRole("tab", { name: "Rule Management", exact: true }).click();
  await page
    .getByLabel("Rule name", { exact: true })
    .fill("QA operations alias " + marker);
  await page.getByLabel("Input pattern", { exact: true }).fill(pattern);
  await selectOption(
    page.getByLabel("Normalized output", { exact: true }),
    "operations-manager",
  );
  await page.getByLabel("Priority", { exact: true }).fill("900");
  await page.getByLabel("Test input", { exact: true }).fill(pattern);
  await page.getByRole("button", { name: "Test rule", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Rule matched");
  await page.getByRole("button", { name: "Save rule", exact: true }).click();
  await expect
    .poll(async () => (await get(request)).snapshot.version)
    .toBe(before.snapshot.version + 1);
  await page
    .getByRole("tab", { name: "Unclassified Review", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Rerun normalization", exact: true })
    .click();
  const review = page.getByRole("region", { name: "Normalized jobs preview" });
  await expect(review).toContainText(
    "Version " +
      before.snapshot.engine_version +
      ":" +
      (before.snapshot.version + 1),
  );
  await selectOption(
    review.getByLabel("Normalization status", { exact: true }),
    "normalized",
  );
  // Missing application URLs in the synthetic provider keep records needs_review even after role classification.
  await selectOption(
    review.getByLabel("Normalization status", { exact: true }),
    "needs_review",
  );
  await expect(review).toContainText("Operations Manager");
  await selectOption(review.getByLabel("Country", { exact: true }), "DE");
  await selectOption(
    review.getByLabel("Role", { exact: true }),
    "operations-manager",
  );
  await selectOption(
    review.getByLabel("Job category", { exact: true }),
    "operations",
  );
  await selectOption(
    review.getByLabel("Workplace", { exact: true }),
    "unknown",
  );
  await review
    .getByLabel("Search normalized titles", { exact: true })
    .fill(pattern);
  await expect(
    review.getByRole("button", { name: unknownTitle, exact: true }),
  ).toBeVisible();
  expect(extractionRequests).toBe(1);
  expect(
    (
      await db.query(
        "select count(*)::int n from public.jobs where board_id=$1",
        [board.id],
      )
    ).rows[0].n,
  ).toBe(0);
  for (const width of [1920, 1440, 1280, 1024, 768, 390]) {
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
    await page.screenshot({
      path: info.outputPath(`normalization-${width}.png`),
    });
  }
  expect(
    await page.evaluate(() =>
      Boolean((window as unknown as { __normXss?: boolean }).__normXss),
    ),
  ).toBe(false);
  expect(errors).toEqual([]);
});
