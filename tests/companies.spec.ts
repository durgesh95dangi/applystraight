import { testOrigin, testDatabasePort } from "./qa-env";
import {
  test,
  expect,
  type BrowserContext,
  type APIRequestContext,
} from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { createApi } from "../server/auth";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { Company, CompanyList } from "../src/shared/companies";

const origin = testOrigin;
const config = {
  host: "127.0.0.1",
  port: testDatabasePort,
  user: "postgres",
  database: "postgres",
  password: process.env.DIRECTAPPLY_TEST_DB_PASSWORD,
};
const db = new Pool(config);
test.beforeEach(async () => {
  await db.query('delete from directapply_auth."rateLimit"');
});
test.afterEach(async () => {
  await db.query('delete from directapply_auth."rateLimit"');
});
test.afterAll(async () => {
  await db.end();
});
async function account(context: BrowserContext, role = "admin") {
  const email = `${randomUUID()}@example.test`,
    password = randomUUID() + "Aa1!";
  const signup = await context.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: { name: "Company QA", email, password },
  });
  expect(signup.status()).toBe(200);
  const { user } = await signup.json();
  await db.query(
    'update directapply_auth."user" set "emailVerified"=true,role=$1 where id=$2',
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
async function create(
  request: APIRequestContext,
  data: Record<string, unknown> = {},
) {
  const response = await request.post("/api/admin/companies", {
    headers: { origin },
    data: {
      name: "Company QA",
      website_url: `https://${randomUUID()}.example.com`,
      ...data,
    },
  });
  expect(response.status(), await response.text()).toBe(201);
  return (await response.json()) as Company;
}
const patch = (
  request: APIRequestContext,
  company: Company,
  data: Record<string, unknown>,
) =>
  request.patch(`/api/admin/companies/${company.id}`, {
    headers: { origin },
    data: { expected_version: company.version, ...data },
  });

test("administrator completes company create, edit, duplicate resolution, status and dashboard workflow", async ({
  context,
  page,
}, testInfo) => {
  const actor = await account(context),
    name = `Registry ${randomUUID()}`,
    domain = `${randomUUID()}.example.com`;
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/admin/companies");
  await expect(
    page.getByRole("heading", { name: "Companies", exact: true, level: 1 }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Add Company", exact: true }).click();
  await page.getByRole("button", { name: "Save Company", exact: true }).click();
  await expect(page.getByLabel(/^Company name/)).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await page.getByLabel(/^Company name/).fill(name);
  await page
    .getByLabel("Official website URL")
    .fill(`https://www.${domain}/about`);
  await page.getByLabel("Industry", { exact: true }).fill("Research");
  await page.getByLabel("Headquarters country").fill("India");
  await page.getByLabel("Headquarters city").fill("Pune");
  await page
    .getByLabel("Official career page URL")
    .fill(`https://${domain}/careers`);
  await page
    .getByLabel("Internal notes")
    .fill("Private company QA notes <script>alert(1)</script>");
  await page.getByRole("button", { name: "Save Company", exact: true }).click();
  await expect(page.getByRole("status")).toContainText(
    "Company created successfully",
  );
  const id = page.url().split("/").pop()!;
  let company = (
    await db.query("select * from public.companies where id=$1", [id])
  ).rows[0];
  expect(company.created_by).toBe(actor.id);
  expect(company.website_domain).toBe(domain);
  expect(company.status).toBe("active");
  await expect(
    page.getByText("Private company QA notes <script>alert(1)</script>", {
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Edit Company", exact: true }).click();
  await page.getByLabel("Company description").fill("Updated description");
  await page.getByLabel(/^Company name/).fill(`${name} Updated`);
  await page.getByRole("button", { name: "Save Changes", exact: true }).click();
  await expect(page.getByRole("status")).toContainText(
    "Company updated successfully",
  );
  const updated = (
    await db.query("select * from public.companies where id=$1", [id])
  ).rows[0];
  expect(updated.description).toBe("Updated description");
  expect(updated.slug).toBe(company.slug);
  expect(updated.created_at).toEqual(company.created_at);
  expect(updated.version).toBe(2);
  await page.getByRole("tab", { name: "Overview", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(
    page.getByRole("tab", { name: "Jobs", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  for (const [label, message] of [
    ["Jobs", "No stored jobs match"],
    ["ATS Configuration", "No ATS boards configured"],
    ["Synchronization", "No imports recorded."],
  ]) {
    await page.getByRole("tab", { name: label, exact: true }).click();
    await expect(page.getByText(message, { exact: true })).toBeVisible();
  }
  await page.getByRole("tab", { name: "Settings", exact: true }).click();
  await page
    .getByRole("button", { name: "Deactivate company", exact: true })
    .click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  expect(
    (await db.query("select status from public.companies where id=$1", [id]))
      .rows[0].status,
  ).toBe("active");
  await page
    .getByRole("button", { name: "Deactivate company", exact: true })
    .click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Deactivate company", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("is now inactive");
  await page
    .getByRole("button", { name: "Activate company", exact: true })
    .click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Activate company", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("is now active");
  await page
    .getByRole("link", { name: "Back to companies", exact: true })
    .click();
  await page.getByLabel("Search companies", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(
    page.getByRole("link", { name: `${name} Updated`, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Company pagination" }),
  ).toContainText("1 matching companies");
  await expect(
    page.getByText("Jobs found (24h)", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Total ATS jobs", { exact: true })).toBeVisible();
  await page.getByRole("combobox", { name: "Sort companies" }).click();
  await page.getByRole("option", { name: "Company name Z to A" }).click();
  await expect(page).toHaveURL(/sort=name_desc/);
  await page.getByRole("combobox", { name: "Sort companies" }).click();
  await page
    .getByRole("option", { name: "Jobs found (24h), most first" })
    .click();
  await expect(page).toHaveURL(/sort=jobs_24h_desc/);
  await page.getByRole("link", { name: "Add Company", exact: true }).click();
  await page.getByLabel(/^Company name/).fill("Duplicate candidate");
  await page
    .getByLabel("Official website URL")
    .fill(`http://${domain}/another/path`);
  await page.getByRole("button", { name: "Save Company", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(
    "already uses this website domain",
  );
  await expect(
    page.getByRole("link", { name: new RegExp(`Review ${name}`) }),
  ).toBeVisible();
  await expect(page.getByLabel(/^Company name/)).toHaveValue(
    "Duplicate candidate",
  );
  await page
    .getByRole("link", { name: new RegExp(`Review ${name}`) })
    .click({ noWaitAfter: true });
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Continue", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: `${name} Updated`,
      exact: true,
      level: 1,
    }),
  ).toBeVisible();
  await page.goto("/admin/dashboard");
  const count = Number(
    (await db.query("select count(*) from public.companies")).rows[0].count,
  );
  await expect(
    page
      .locator(".adm-stat")
      .filter({
        has: page.getByRole("link", {
          name: "Manage companies",
          exact: true,
        }),
      })
      .locator(".adm-stat-value"),
  ).toHaveText(count.toLocaleString());
  await expect(
    page.getByText(`Company added: ${name} Updated`, { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("company-dashboard.png"),
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Open account menu", exact: true })
    .click();
  await page.getByRole("menuitem", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  expect(
    (await context.request.get(`/api/admin/companies/${id}`)).status(),
  ).toBe(401);
  expect(errors).toEqual([]);
});

test("server search, filters, sorting, pagination, exact counts and concurrent edit protection use real records", async ({
  context,
}) => {
  await account(context);
  const request = context.request,
    marker = `Batch${randomUUID()}`;
  const before = (await (await request.get("/api/admin/companies")).json())
    .summary;
  const records: Company[] = [];
  for (let i = 0; i < 31; i++)
    records.push(
      await create(request, {
        name: `${marker} ${String(i).padStart(2, "0")}`,
        industry: marker,
        headquarters_country: i % 2 ? "India" : "Canada",
        status: i % 2 ? "inactive" : "active",
        careers_url:
          i % 2 ? null : `https://${randomUUID()}.example.com/careers`,
      }),
    );
  const list = async (query: string) =>
    (await (
      await request.get(`/api/admin/companies?${query}`)
    ).json()) as CompanyList;
  let result = await list(`q=${marker}&sort=name&page_size=10&page=2`);
  expect(result.total).toBe(31);
  expect(result.items.map((row) => row.name)).toEqual(
    records.slice(10, 20).map((row) => row.name),
  );
  expect(result.pages).toBe(4);
  expect(result.items[0].jobs_in_current_window).toBe(0);
  expect(result.items[0].total_tracked_jobs).toBe(0);
  result = await list(`q=${marker}&sort=name_desc&page_size=100`);
  expect(result.items.map((row) => row.id)).toEqual(
    [...records].reverse().map((row) => row.id),
  );
  for (const sort of [
    "jobs_24h_desc",
    "jobs_24h_asc",
    "jobs_total_desc",
    "jobs_total_asc",
  ]) {
    result = await list(`q=${marker}&sort=${sort}&page_size=100`);
    expect(result.items).toHaveLength(31);
    expect(result.items[0].jobs_in_current_window).toBe(0);
    expect(result.items[0].total_tracked_jobs).toBe(0);
  }
  for (const size of [10, 25, 50, 100]) {
    result = await list(`industry=${marker}&page_size=${size}`);
    expect(result.items.length).toBe(Math.min(size, 31));
  }
  result = await list(`q=${marker}&status=active&country=canada&careers=yes`);
  expect(result.total).toBe(16);
  result = await list(`industry=${marker}&country=India&careers=no`);
  expect(result.total).toBe(15);
  expect((await list(`q=${records[0].website_domain}`)).items[0].id).toBe(
    records[0].id,
  );
  expect((await list(`q=${encodeURIComponent("' OR 1=1 --")}`)).total).toBe(0);
  expect((await list("q=%25")).total).toBe(0);
  expect((await list(`q=${marker}&page=999`)).page).toBe(2);
  result = await list(`industry=${marker}&sort=added`);
  expect(result.items[0].id).toBe(records[30].id);
  expect(result.summary).toEqual({
    total: before.total + 31,
    active: before.active + 16,
    inactive: before.inactive + 15,
    with_careers: before.with_careers + 16,
  });
  expect(result.industries).toContain(marker);
  const edit = await patch(request, records[0], {
    description: "first editor",
  });
  expect(edit.status()).toBe(200);
  const changed = await edit.json();
  expect(changed.version).toBe(2);
  const stale = await patch(request, records[0], {
    description: "stale editor",
  });
  expect(stale.status()).toBe(409);
  expect((await stale.json()).code).toBe("STALE_VERSION");
  expect((await list(`industry=${marker}&sort=updated`)).items[0].id).toBe(
    records[0].id,
  );
  const domain = `${randomUUID()}.example.com`;
  const concurrent = await Promise.all([
    request.post("/api/admin/companies", {
      headers: { origin },
      data: { name: "Concurrent A", website_url: `https://www.${domain}` },
    }),
    request.post("/api/admin/companies", {
      headers: { origin },
      data: { name: "Concurrent B", website_url: `http://${domain}/careers` },
    }),
  ]);
  expect(concurrent.map((response) => response.status()).sort()).toEqual([
    201, 409,
  ]);
  const sameName = await create(request, { name: records[0].name });
  expect(sameName.slug).not.toBe(records[0].slug);
});

test("company APIs validate inputs, block mass assignment and require live administrator sessions and trusted origins", async ({
  context,
  browser,
}) => {
  const anonymous = await browser.newContext({ baseURL: origin }),
    customer = await browser.newContext({ baseURL: origin });
  await account(customer, "user");
  const id = randomUUID();
  for (const path of [
    "/admin/companies",
    "/admin/companies/new",
    `/admin/companies/${id}`,
    `/admin/companies/${id}/edit`,
  ]) {
    expect(
      (await anonymous.request.get(path, { maxRedirects: 0 })).status(),
    ).toBe(302);
    expect((await customer.request.get(path)).status()).toBe(403);
  }
  for (const client of [anonymous.request, customer.request])
    for (const [method, path] of [
      ["GET", "/api/admin/companies"],
      ["POST", "/api/admin/companies"],
      ["GET", `/api/admin/companies/${id}`],
      ["PATCH", `/api/admin/companies/${id}`],
      ["GET", "/api/admin/dashboard"],
    ]) {
      const response = await client.fetch(path, {
        method,
        headers: { origin },
        ...(method === "POST" || method === "PATCH"
          ? { data: { name: "Intruder", internal_notes: "never written" } }
          : {}),
      });
      expect(response.status()).toBe(client === anonymous.request ? 401 : 403);
      expect(await response.text()).not.toContain("internal_notes");
    }
  const actor = await account(context),
    request = context.request,
    company = await create(request, { internal_notes: "Private notes QA" });
  for (const protectedField of [
    "id",
    "slug",
    "created_by",
    "created_at",
    "updated_at",
    "website_domain",
    "version",
    "role",
  ]) {
    const response = await patch(request, company, {
      [protectedField]: randomUUID(),
    });
    expect(response.status()).toBe(400);
    expect((await response.json()).code).toBe("PROTECTED_FIELDS");
  }
  for (const url of [
    "javascript:alert(1)",
    "file:///etc/passwd",
    "data:text/html,x",
    "https://user:pass@example.com",
    "http://127.0.0.1",
    "https://localhost",
    "https://board.internal",
    "http://[::1]",
    "http://2130706433",
    "https://company.example/a b",
  ]) {
    const response = await request.post("/api/admin/companies", {
      headers: { origin },
      data: { name: "Unsafe URL", website_url: url },
    });
    expect(response.status(), url).toBe(400);
  }
  expect(
    (
      await request.post("/api/admin/companies", {
        headers: { origin },
        data: { name: " ", website_url: "" },
      })
    ).status(),
  ).toBe(400);
  expect((await patch(request, company, { name: "\u0000" })).status()).toBe(
    400,
  );
  expect((await request.get("/api/admin/companies/not-a-uuid")).status()).toBe(
    400,
  );
  expect((await request.get(`/api/admin/companies/${id}`)).status()).toBe(404);
  for (const query of [
    "page_size=1000",
    "sort=name;drop table companies",
    "page=-1",
    "status=deleted",
    "status=active&status=inactive",
    "extra=true",
  ]) {
    expect((await request.get(`/api/admin/companies?${query}`)).status()).toBe(
      400,
    );
  }
  expect(
    (
      await request.post("/api/admin/companies", {
        headers: { origin: "https://untrusted.test" },
        data: { name: "CSRF" },
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await request.post("/api/admin/companies", {
        headers: { origin, "Content-Type": "application/json" },
        data: "{",
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post("/api/admin/companies", {
        headers: { origin, "Content-Type": "application/json" },
        data: JSON.stringify({ name: "x".repeat(140000) }),
      })
    ).status(),
  ).toBe(413);
  expect(
    (
      await request.delete(`/api/admin/companies/${company.id}`, {
        headers: { origin },
      })
    ).status(),
  ).toBe(405);
  // Slugs and UUIDs share the same public projection, including for customers.
  // Assert the complete shape so newly added administrative fields cannot leak.
  const publicProfile = {
    id: company.id,
    name: company.name,
    slug: company.slug,
    website_domain: company.website_domain,
    website_url: company.website_url,
    careers_url: null,
    logo_url: null,
    industry: null,
    company_size: null,
    headquarters_city: null,
    headquarters_country: null,
    description: null,
    active_job_count: 0,
    linkedin_url: null,
  };
  const adminDetail = await request.get(`/api/admin/companies/${company.id}`);
  expect(adminDetail.status()).toBe(200);
  expect(await adminDetail.json()).toMatchObject({
    internal_notes: "Private notes QA",
    created_by: actor.id,
    version: company.version,
    metrics: expect.any(Object),
  });
  for (const client of [anonymous.request, customer.request]) {
    expect(
      (await client.get(`/api/admin/companies/${company.id}`)).status(),
    ).toBe(client === anonymous.request ? 401 : 403);
    for (const key of [company.id, company.slug]) {
      const response = await client.get(`/api/companies/${key}`);
      expect(response.status()).toBe(200);
      expect(await response.json()).toEqual({ company: publicProfile });
      const jobs = await client.get(`/api/companies/${key}/jobs`);
      expect(jobs.status()).toBe(200);
      expect(await jobs.json()).toMatchObject({
        company: publicProfile,
        items: [],
        total: 0,
      });
    }
    for (const [method, path] of [
      ["POST", "/api/companies"],
      ["PATCH", `/api/companies/${company.id}`],
      ["DELETE", `/api/companies/${company.id}`],
    ]) {
      const response = await client.fetch(path, {
        method,
        headers: { origin },
        data: { name: "Public write must fail" },
      });
      expect(response.status()).toBe(405);
      expect(response.headers().allow).toBe("GET");
    }
  }
  // Exercise invalidation after both aliases have been cached by real HTTP reads.
  const deactivated = await patch(request, company, { status: "inactive" });
  expect(deactivated.status()).toBe(200);
  const inactive = await deactivated.json();
  for (const client of [anonymous.request, customer.request])
    for (const key of [company.id, company.slug, id, `missing-${id}`])
      for (const suffix of ["", "/jobs"]) {
        const response = await client.get(`/api/companies/${key}${suffix}`);
        expect(response.status()).toBe(404);
        expect(await response.json()).toEqual({
          error: "Company not found.",
          code: "COMPANY_NOT_FOUND",
          fields: {},
        });
      }
  const reactivated = await patch(request, inactive, { status: "active" });
  expect(reactivated.status()).toBe(200);
  for (const key of [company.id, company.slug]) {
    const response = await anonymous.request.get(`/api/companies/${key}`);
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ company: publicProfile });
  }
  await db.query(
    "update directapply_auth.\"user\" set role='user' where id=$1",
    [actor.id],
  );
  expect(
    (await patch(request, company, { name: "Revoked admin" })).status(),
  ).toBe(401);
  await anonymous.close();
  await customer.close();
});

test("database constraints, immutable identity, RLS, audit records and migration replay protect the registry", async ({
  context,
}) => {
  const actor = await account(context),
    request = context.request,
    company = await create(request, {
      internal_notes: "AUDIT_PRIVATE_SENTINEL",
    });
  const edited = await patch(request, company, { description: "changed" });
  expect(edited.status()).toBe(200);
  let current = await edited.json();
  current = await (
    await patch(request, current, { status: "inactive" })
  ).json();
  await patch(request, current, { status: "active" });
  const audit = (
    await db.query(
      "select event,actor_id,target_id from directapply_auth.security_audit_log where target_id=$1 order by created_at,id",
      [company.id],
    )
  ).rows;
  // Both creation events share their transaction timestamp; UUID order is not chronology.
  expect(
    audit
      .slice(0, 2)
      .map((row) => row.event)
      .sort(),
  ).toEqual(["company.created", "company.sync_schedule_created"]);
  expect(audit.slice(2).map((row) => row.event)).toEqual([
    "company.updated",
    "company.deactivated",
    "company.activated",
  ]);
  expect(audit.every((row) => row.actor_id === actor.id)).toBe(true);
  expect(JSON.stringify(audit)).not.toContain("AUDIT_PRIVATE_SENTINEL");
  const runtime = new Pool({
    ...config,
    options: "-c role=directapply_server",
  });
  try {
    await expect(
      runtime.query("delete from public.companies where id=$1", [company.id]),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      runtime.query("update public.companies set name='spoof' where id=$1", [
        company.id,
      ]),
    ).rejects.toMatchObject({ code: "42501" });
    const connection = await runtime.connect();
    async function forbidden(sql: string, code: string) {
      await connection.query("begin");
      await connection.query(
        "select set_config('directapply.actor_id',$1,true)",
        [actor.id],
      );
      try {
        await expect(connection.query(sql, [company.id])).rejects.toMatchObject(
          { code },
        );
      } finally {
        await connection.query("rollback");
      }
    }
    try {
      await forbidden(
        "update public.companies set created_by=gen_random_uuid() where id=$1",
        "42501",
      );
      await forbidden(
        "update public.companies set slug='modified-slug' where id=$1",
        "42501",
      );
      await forbidden(
        "update public.companies set name='' where id=$1",
        "23514",
      );
      await forbidden(
        "update public.companies set status='deleted' where id=$1",
        "23514",
      );
      await forbidden(
        "update public.companies set website_url='javascript:alert(1)' where id=$1",
        "23514",
      );
    } finally {
      connection.release();
    }
    await db.query(
      "do $$ begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if; if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if; end $$",
    );
    for (const role of ["anon", "authenticated"]) {
      const result = await db.query(
        "select has_table_privilege($1,'public.companies','SELECT') permitted",
        [role],
      );
      expect(result.rows[0].permitted).toBe(false);
    }
    expect(
      (
        await db.query(
          "select relrowsecurity from pg_class where oid='public.companies'::regclass",
        )
      ).rows[0].relrowsecurity,
    ).toBe(true);
    const before = (await db.query("select count(*) from public.companies"))
      .rows[0].count;
    await promisify(execFile)(process.execPath, ["scripts/migrate.mjs"], {
      env: {
        ...process.env,
        DATABASE_URL: `postgresql://postgres:${config.password}@127.0.0.1:${testDatabasePort}/postgres`,
      },
    });
    expect(
      (await db.query("select count(*) from public.companies")).rows[0].count,
    ).toBe(before);
    expect(
      (
        await db.query(
          "select count(*) from directapply_auth.schema_migrations where version='companies_v1'",
        )
      ).rows[0].count,
    ).toBe("1");
  } finally {
    await runtime.end();
  }
});

test("company loading, safe failure recovery, responsive layouts and unsaved form prompts work", async ({
  context,
  page,
}, testInfo) => {
  const actor = await account(context);
  const company = await create(context.request);
  let failed = true;
  await page.route("**/api/admin/companies", async (route) => {
    if (failed)
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: "DATABASE_PASSWORD_PRIVATE" }),
      });
    else await route.continue();
  });
  await page.goto("/admin/companies");
  await expect(page.getByRole("alert")).toContainText(
    "temporarily unavailable",
  );
  await expect(page.locator("body")).not.toContainText(
    "DATABASE_PASSWORD_PRIVATE",
  );
  failed = false;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.locator(".cmp-table")).toBeVisible();
  await page.unroute("**/api/admin/companies");
  for (const width of [1920, 1440, 1280, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/admin/companies");
    await expect(page.locator(".cmp-table")).toBeVisible();
    expect(
      await page
        .locator(".adm-list-toolbar")
        .filter({ has: page.getByLabel("Search companies") })
        .evaluate((element) => getComputedStyle(element).flexDirection),
    ).toBe("row");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath(`companies-${width}.png`),
      fullPage: false,
    });
    await page.goto(`/admin/companies/${company.id}`);
    await expect(
      page.getByRole("tablist", { name: "Company details" }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.goto(`/admin/companies/${company.id}/edit`);
    await expect(page.getByLabel(/^Company name/)).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await page.getByLabel(/^Company name/).fill("Unsaved company");
  await page
    .getByRole("link", { name: "Cancel", exact: true })
    .click({ noWaitAfter: true });
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Keep editing", exact: true })
    .click();
  await expect(page.getByLabel(/^Company name/)).toHaveValue("Unsaved company");
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await page
    .getByLabel("Company logo URL")
    .fill("https://remote-logo.example.com/logo.png");
  await page.getByRole("button", { name: "Save Changes" }).click();
  await expect(page.getByRole("status")).toContainText("updated successfully");
  expect(requests.some((url) => url.includes("remote-logo.example.com"))).toBe(
    false,
  );
  // A real session lookup is required; inject a failure only at company query time.
  const proxy = new Proxy(db, {
    get(target, key) {
      if (key === "query")
        return (sql: string, ...args: unknown[]) =>
          sql.includes("public.companies")
            ? Promise.reject(new Error("PRIVATE_CONNECTION_STRING"))
            : Reflect.apply(target.query, target, [sql, ...args]);
      return Reflect.get(target, key);
    },
  });
  const api = createApi(
    proxy,
    origin,
    "test-company-error-secret-32-characters-minimum",
    async () => {},
  );
  const login = await api(
    new Request(`${origin}/api/auth/sign-in/email`, {
      method: "POST",
      headers: { origin, "Content-Type": "application/json" },
      body: JSON.stringify({ email: actor.email, password: actor.password }),
    }),
  );
  expect(login.status).toBe(200);
  const cookie = login.headers
    .getSetCookie()
    .map((item) => item.split(";")[0])
    .join("; ");
  const response = await api(
    new Request(`${origin}/api/admin/dashboard`, { headers: { cookie } }),
  );
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain("PRIVATE_CONNECTION_STRING");
});
