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
import {
  apiEndpoint,
  boardConfig,
  detectBoard,
  methodStatus,
  officialBoardUrl,
  providers,
  type BoardInput,
  type CompanyBoard,
  type ConnectionResult,
  type Provider,
} from "../src/shared/ats";
import { testConnection } from "../server/ats/tester";
import { connectionReceipts } from "../server/ats/receipt";
import {
  createBoardRepository,
  methodActivitySql,
} from "../server/ats/repository";
import { createApi } from "../server/auth";
import { readFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

test("company boards migration preserves existing company and administrator records and replays safely", async () => {
  const name = "directapply_ats_upgrade_" + randomUUID().replaceAll("-", ""),
    actor = randomUUID(),
    id = randomUUID();
  await db.query(`create database "${name}"`);
  const upgrade = new Pool({ ...config, database: name, max: 1 });
  try {
    for (const file of [
      "20261129140113_better_auth.sql",
      "20261129150000_admin_security.sql",
      "20261129160000_companies.sql",
    ])
      await upgrade.query(
        await readFile(
          new URL(`../database/migrations/${file}`, import.meta.url),
          "utf8",
        ),
      );
    await upgrade.query(
      "insert into directapply_auth.\"user\"(id,name,email,\"emailVerified\",role) values($1,'Preserved administrator',$2,true,'admin')",
      [actor, `${actor}@example.test`],
    );
    const client = await upgrade.connect();
    try {
      await client.query("begin");
      await client.query("select set_config('directapply.actor_id',$1,true)", [
        actor,
      ]);
      await client.query(
        "insert into public.companies(id,name,slug,website_url,created_by,internal_notes) values($1,'Preserved company','preserved-company','https://preserved.example.com',$2,'Private preserved notes')",
        [id, actor],
      );
      await client.query("commit");
    } finally {
      client.release();
    }
    for (let i = 0; i < 2; i++)
      await promisify(execFile)(process.execPath, ["scripts/migrate.mjs"], {
        env: {
          ...process.env,
          DATABASE_URL: `postgresql://postgres:${config.password}@127.0.0.1:${testDatabasePort}/${name}`,
        },
      });
    const boardProbe = await upgrade.connect();
    try {
      await boardProbe.query("begin");
      await boardProbe.query(
        "select set_config('directapply.actor_id',$1,true)",
        [actor],
      );
      await expect(
        boardProbe.query(
          "insert into public.company_boards(company_id,board_name,provider,board_identifier,api_region,board_url,api_url,created_by) values($1,'Capgemini India','capgemini','in-en','global','https://www.capgemini.com/in-en/careers/join-capgemini/job-search/?page=1&size=11&country_code=in-en','https://cg-jobstream-api.azurewebsites.net/api/job-search?country_code=in-en&page=1&size=100',$2)",
          [id, actor],
        ),
      ).rejects.toThrow(/company_boards_no_capgemini/);
      await boardProbe.query("rollback");
    } catch (error) {
      await boardProbe.query("rollback");
      throw error;
    } finally {
      boardProbe.release();
    }
    const before = (
      await upgrade.query("select * from public.companies where id=$1", [id])
    ).rows[0];
    expect(
      (await upgrade.query("select * from public.companies where id=$1", [id]))
        .rows[0],
    ).toEqual({ ...before, created_import_batch_id: null });
    expect(
      (
        await upgrade.query(
          'select role from directapply_auth."user" where id=$1',
          [actor],
        )
      ).rows[0].role,
    ).toBe("admin");
    expect(
      (await upgrade.query("select count(*) from public.company_boards"))
        .rows[0].count,
    ).toBe("0");
    expect(
      (
        await upgrade.query(
          "select count(*) from directapply_auth.schema_migrations where version='company_boards_v1'",
        )
      ).rows[0].count,
    ).toBe("1");
  } finally {
    await upgrade.end();
    await db.query(`drop database "${name}"`);
  }
});

test("board search, filters and pagination stay server-side and duplicate races are atomic", async ({
  context,
}) => {
  await account(context);
  const request = context.request,
    organization = await company(request),
    marker = `qa-list-${randomUUID()}`;
  for (let i = 0; i < 16; i++)
    await create(request, {
      ...input(
        organization.id,
        i % 2 ? "lever" : "greenhouse",
        `${marker}-${i}`,
      ),
      is_enabled: i % 2 === 0,
    });
  const list = async (query: string) =>
    await (await request.get(`/api/admin/boards?${query}`)).json();
  expect((await list(`q=${marker}&page_size=10&page=2`)).items.length).toBe(6);
  expect(
    (await list(`q=${marker}&provider=lever&enabled=false&status=not_verified`))
      .total,
  ).toBe(8);
  expect(
    (await list(`q=${encodeURIComponent(organization.name)}&page_size=10`))
      .total,
  ).toBe(16);
  expect((await list(`q=${marker}&status=connected`)).total).toBe(0);
  for (const size of [10, 25, 50, 100])
    expect((await list(`q=${marker}&page_size=${size}`)).items.length).toBe(
      Math.min(size, 16),
    );
  const data = input(organization.id),
    responses = await Promise.all([
      request.post("/api/admin/boards", { headers: { origin }, data }),
      request.post("/api/admin/boards", { headers: { origin }, data }),
    ]);
  expect(responses.map((response) => response.status()).sort()).toEqual([
    201, 409,
  ]);
});

test("configuration edits and role revocation during a pending connection test cannot publish stale verification", async ({
  context,
}) => {
  const actor = await account(context),
    organization = await company(context.request);
  let board = await create(context.request, input(organization.id));
  const runtime = new Pool({
    ...config,
    options: "-c role=directapply_server",
    max: 4,
  });
  let release!: () => void, started!: () => void;
  let gate = new Promise<void>((resolve) => (release = resolve)),
    waiting = new Promise<void>((resolve) => (started = resolve));
  const api = createApi(
    runtime,
    origin,
    randomUUID() + randomUUID(),
    async () => {},
    undefined,
    async () => {
      started();
      await gate;
      return Response.json({ jobs: [] });
    },
  );
  try {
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
      .map((value) => value.split(";")[0])
      .join("; ");
    const testSaved = () =>
      api(
        new Request(`${origin}/api/admin/boards/${board.id}/test`, {
          method: "POST",
          headers: { origin, cookie, "Content-Type": "application/json" },
          body: JSON.stringify({ expected_version: board.version }),
        }),
      );
    let pending = testSaved();
    await waiting;
    const edit = await context.request.patch(`/api/admin/boards/${board.id}`, {
      headers: { origin },
      data: {
        provider: "greenhouse",
        board_identifier: `qa-changed-${randomUUID()}`,
        api_region: "global",
        board_url: "",
        expected_version: board.version,
      },
    });
    expect(edit.status()).toBe(200);
    board = await edit.json();
    release();
    expect((await pending).status).toBe(409);
    expect(board.connection_status).toBe("untested");
    gate = new Promise<void>((resolve) => (release = resolve));
    waiting = new Promise<void>((resolve) => (started = resolve));
    pending = testSaved();
    await waiting;
    await db.query(
      "update directapply_auth.\"user\" set role='user' where id=$1",
      [actor.id],
    );
    release();
    expect((await pending).status).toBe(401);
    expect(
      (
        await db.query(
          "select connection_status,last_tested_at from public.company_boards where id=$1",
          [board.id],
        )
      ).rows[0],
    ).toEqual({ connection_status: "untested", last_tested_at: null });
  } finally {
    release();
    await runtime.end();
  }
});
const origin = testOrigin,
  config = {
    host: "127.0.0.1",
    port: testDatabasePort,
    user: "postgres",
    database: "postgres",
    password: process.env.DIRECTAPPLY_TEST_DB_PASSWORD,
  },
  db = new Pool(config);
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
    data: { email, password, name: "ATS QA" },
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
async function company(request: APIRequestContext) {
  const response = await request.post("/api/admin/companies", {
    headers: { origin },
    data: {
      name: `ATS Registry ${randomUUID()}`,
      website_url: `https://${randomUUID()}.example.com`,
    },
  });
  expect(response.status()).toBe(201);
  return response.json() as Promise<{
    id: string;
    name: string;
    version: number;
  }>;
}
function input(
  company_id: string,
  provider: Provider = "greenhouse",
  identifier = `qa-${randomUUID()}`,
): BoardInput {
  return {
    company_id,
    board_name: `Board ${identifier}`,
    provider,
    board_identifier: identifier,
    api_region: "global",
    board_url: "",
    is_enabled: true,
  };
}
async function create(
  request: APIRequestContext,
  data: BoardInput,
  receipt?: string,
) {
  const response = await request.post("/api/admin/boards", {
    headers: { origin },
    data: { ...data, ...(receipt ? { verification_receipt: receipt } : {}) },
  });
  expect(response.status(), await response.text()).toBe(201);
  return response.json() as Promise<CompanyBoard>;
}
async function preview(request: APIRequestContext, data: BoardInput) {
  const response = await request.post("/api/admin/ats/test", {
    headers: { origin },
    data: {
      provider: data.provider,
      board_identifier: data.board_identifier,
      api_region: data.api_region,
    },
  });
  expect(response.status(), await response.text()).toBe(200);
  return response.json() as Promise<{
    result: ConnectionResult;
    verification_receipt: string;
  }>;
}

test("extraction enforces admin access, board eligibility, per-board leases and provider cooldowns", async ({
  context,
  browser,
}) => {
  const req = context.request,
    requestRun = (id: string, version: number, extra = {}) =>
      req.post("/api/admin/boards/" + id + "/extract", {
        headers: { origin },
        data: { expected_version: version, ...extra },
      });
  expect((await requestRun(randomUUID(), 1)).status()).toBe(401);
  const customer = await browser.newContext({ baseURL: origin });
  try {
    await account(customer, "user");
    expect(
      (
        await customer.request.post(
          "/api/admin/boards/" + randomUUID() + "/extract",
          { headers: { origin }, data: { expected_version: 1 } },
        )
      ).status(),
    ).toBe(403);
  } finally {
    await customer.close();
  }
  await account(context);
  const org = await company(req),
    draft = input(org.id, "greenhouse", "preview-failure-" + randomUUID());
  let board = await create(req, draft);
  expect((await requestRun(randomUUID(), 1)).status()).toBe(404);
  expect(
    (
      await requestRun(board.id, board.version, {
        api_url: "https://example.com",
      })
    ).status(),
  ).toBe(400);
  expect((await (await requestRun(board.id, board.version)).json()).code).toBe(
    "BOARD_UNVERIFIED",
  );
  const verified = await req.post("/api/admin/boards/" + board.id + "/test", {
    headers: { origin },
    data: { expected_version: board.version },
  });
  board = (await verified.json()).board;
  const lease = await db.connect();
  try {
    await lease.query("begin");
    await lease.query("select pg_advisory_xact_lock(681430117,hashtext($1))", [
      board.id,
    ]);
    expect(
      (await (await requestRun(board.id, board.version)).json()).code,
    ).toBe("EXTRACTION_IN_PROGRESS");
  } finally {
    await lease.query("rollback");
    lease.release();
  }
  const first = await requestRun(board.id, board.version);
  expect(first.headers()["cache-control"]).toBe("no-store");
  expect(await first.json()).toMatchObject({
    status: "failed",
    snapshot_complete: false,
    error: { code: "PROVIDER_RATE_LIMIT", retry_after_ms: 120000 },
  });
  const second = await requestRun(board.id, board.version);
  expect(second.status()).toBe(429);
  expect((await second.json()).code).toBe("PROVIDER_COOLDOWN");
  board = await (
    await req.patch("/api/admin/boards/" + board.id, {
      headers: { origin },
      data: { expected_version: board.version, is_enabled: false },
    })
  ).json();
  expect((await (await requestRun(board.id, board.version)).json()).code).toBe(
    "BOARD_DISABLED",
  );
  const lever = await create(req, input(org.id, "lever"));
  expect((await (await requestRun(lever.id, lever.version)).json()).code).toBe(
    "BOARD_UNVERIFIED",
  );
  await req.patch("/api/admin/companies/" + org.id, {
    headers: { origin },
    data: { expected_version: org.version, status: "inactive" },
  });
  expect((await (await requestRun(board.id, board.version)).json()).code).toBe(
    "COMPANY_INACTIVE",
  );
  expect(
    (
      await db.query(
        "select count(*)::int n from public.jobs where board_id=$1",
        [board.id],
      )
    ).rows[0].n,
  ).toBe(0);
});

test("administrator fetches, searches and inspects a temporary Greenhouse preview", async ({
  context,
  page,
}) => {
  await account(context);
  const request = context.request,
    org = await company(request),
    data = input(org.id, "greenhouse", "preview-" + randomUUID());
  const receipt = await preview(request, data),
    board = await create(request, data, receipt.verification_receipt);
  await page.goto("/admin/companies/" + org.id + "?tab=ats");
  await page
    .getByRole("button", { name: "Actions for " + board.board_name })
    .click();
  await page.getByRole("menuitem", { name: "Fetch Jobs" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("status")).toContainText("Fetching");
  await expect(
    dialog.getByRole("heading", { name: "Extraction completed" }),
  ).toBeVisible();
  await expect(
    dialog.getByText("Showing 2 of 2", { exact: false }),
  ).toBeVisible();
  await dialog.getByLabel("Search title or location").fill("london");
  await expect(
    dialog.getByRole("button", { name: "Operations lead" }),
  ).toHaveCount(0);
  await selectOption(
    dialog.getByLabel("Department", { exact: true }),
    "Engineering",
  );
  await dialog.getByRole("button", { name: "Platform engineer" }).click();
  await expect(
    dialog.getByText("Build reliable services.", { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("link", { name: "Original posting" }),
  ).toHaveAttribute(
    "href",
    "https://job-boards.greenhouse.io/example/jobs/1001",
  );
  await expect(
    dialog.getByText("Published by source").locator(".."),
  ).toContainText(/20\d{2}/);
  await page.clock.install();
  await page.clock.fastForward(301000);
  // Expiration also runs when a background tab returns to the foreground.
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(dialog.getByRole("alert")).toContainText("expired");
  await expect(dialog.getByText("Build reliable services.")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Close preview" }).click();
  await page.goto("/admin/dashboard");
  await expect(
    page.getByRole("heading", { name: "Jobs extracted", exact: true }).first(),
  ).toBeVisible();
  expect((await request.get("/api/admin/dashboard")).status()).toBe(200);
});

test("deterministic ATS detection validates exact official hosts, identifiers, regions and supported job paths", async () => {
  const uid = randomUUID();
  for (const [url, provider, identifier, region] of [
    ["https://boards.greenhouse.io/acme", "greenhouse", "acme", "global"],
    [
      "https://job-boards.greenhouse.io/acme/jobs/123?source=site",
      "greenhouse",
      "acme",
      "global",
    ],
    [
      "https://boards.greenhouse.io/very_awesome_inc/",
      "greenhouse",
      "very_awesome_inc",
      "global",
    ],
    [`https://jobs.lever.co/acme/${uid}/apply?x=1`, "lever", "acme", "global"],
    [
      "https://jobs.eu.lever.co/acme/?department=Product",
      "lever",
      "acme",
      "eu",
    ],
    [
      `https://jobs.ashbyhq.com/Ashby/${uid}/application`,
      "ashby",
      "Ashby",
      "global",
    ],
    [
      "https://apply.workable.com/1000heads/",
      "workable",
      "1000heads",
      "global",
    ],
    [
      "https://apply.workable.com/cmicareers/j/558C9F46B4/apply",
      "workable",
      "cmicareers",
      "global",
    ],
    ["https://zoey.teamtailor.com", "teamtailor", "zoey", "global"],
    [
      "https://wrightsbarbecue.na.teamtailor.com/jobs/753029-pit-crew",
      "teamtailor",
      "wrightsbarbecue",
      "na",
    ],
    [
      "https://assemblyfour.au.teamtailor.com/jobs",
      "teamtailor",
      "assemblyfour",
      "au",
    ],
    [
      "https://jobs.smartrecruiters.com/XPPower2",
      "smartrecruiters",
      "XPPower2",
      "global",
    ],
    [
      "https://careers.smartrecruiters.com/Xplor/744000164022619-accountant",
      "smartrecruiters",
      "Xplor",
      "global",
    ],
    ["https://zensai.recruitee.com", "recruitee", "zensai", "global"],
    [
      "https://zensai.recruitee.com/o/product-marketing-manager-1/c/new",
      "recruitee",
      "zensai",
      "global",
    ],
    ["https://yeshouse.bamboohr.com/careers", "bamboohr", "yeshouse", "global"],
    // Capgemini pages now detect as JSON API boards with the Capgemini preset
    // (tests/providers.spec.ts, "JSON API (custom) method").
    [
      "https://yeshouse.bamboohr.com/careers/78",
      "bamboohr",
      "yeshouse",
      "global",
    ],
  ]) {
    const detected = detectBoard(url);
    expect(detected.status, url).toBe("supported");
    if (detected.status === "supported") {
      expect(detected.config).toEqual({
        provider,
        board_identifier: identifier,
        api_region: region,
      });
      expect(detected.api_url).toBe(apiEndpoint(detected.config));
    }
  }
  for (const url of [
    "https://company.example/careers",
    "https://jobs.lever.co.evil.example/acme",
    "https://evil-jobs.ashbyhq.com/acme",
    "https://127.0.0.1/acme",
    "https://jobs.lever.co./acme",
    "https://www.teamtailor.com/jobs",
    "https://www.bamboohr.com/careers",
    "https://www.recruitee.com",
    "https://api.smartrecruiters.com/acme",
  ]) {
    expect(detectBoard(url).status).toBe("unsupported");
  }
  for (const url of [
    "javascript:alert(1)",
    "http://jobs.lever.co/acme",
    "https://user@jobs.lever.co/acme",
    "https://jobs.lever.co:444/acme",
    "not a URL",
    "https://jobs.lever.co/acme%2fother",
    "https://boards.greenhouse.io/123",
    "https://boards.greenhouse.io/embed/job_board?for=acme",
    "https://jobs.lever.co/acme/not-a-job-id",
    "https://www.capgemini.com/in-en/careers/join-capgemini/job-search/?country_code=gb-en",
  ]) {
    expect(detectBoard(url).status, url).toBe("invalid");
  }
  for (const id of [
    "../internal",
    "https://127.0.0.1",
    "a/b",
    "a?x=1",
    "a#fragment",
    "a%2fsecret",
    "a b",
    "a".repeat(129),
  ])
    expect(() =>
      boardConfig({ provider: "greenhouse", board_identifier: id }),
    ).toThrow();
  for (const id of [
    "../internal",
    "a..b",
    "a  b",
    ".leading",
    "trailing.",
    "a/b",
    "a%2fsecret",
  ])
    expect(() =>
      boardConfig({ provider: "ashby", board_identifier: id }),
    ).toThrow();
  expect(detectBoard("https://jobs.ashbyhq.com/abaka.ai")).toMatchObject({
    status: "supported",
    config: {
      provider: "ashby",
      board_identifier: "abaka.ai",
      api_region: "global",
    },
    api_url: "https://api.ashbyhq.com/posting-api/job-board/abaka.ai",
    board_url: "https://jobs.ashbyhq.com/abaka.ai",
  });
  expect(detectBoard("https://jobs.ashbyhq.com/abode%20money")).toMatchObject({
    status: "supported",
    config: {
      provider: "ashby",
      board_identifier: "abode money",
      api_region: "global",
    },
    api_url: "https://api.ashbyhq.com/posting-api/job-board/abode%20money",
    board_url: "https://jobs.ashbyhq.com/abode%20money",
  });
  expect(
    apiEndpoint({
      provider: "lever",
      board_identifier: "acme",
      api_region: "eu",
    }),
  ).toBe("https://api.eu.lever.co/v0/postings/acme?mode=json");
  expect(
    officialBoardUrl({
      provider: "lever",
      board_identifier: "acme",
      api_region: "eu",
    }),
  ).toBe("https://jobs.eu.lever.co/acme");
  expect(() =>
    apiEndpoint({ provider: "constructor", board_identifier: "acme" }),
  ).toThrow();
  expect(() =>
    apiEndpoint({
      provider: "ashby",
      board_identifier: "acme",
      api_region: "eu",
    }),
  ).toThrow();
});

test("shared connection tester handles valid, empty, malformed, oversized, redirected and unavailable providers safely", async () => {
  for (const provider of Object.keys(providers) as Provider[]) {
    // JSON API boards need their own settings; tested in providers.spec.ts.
    if (provider === "json_api") continue;
    // Finds its own list; tested in successfactors-site.test.ts.
    if (provider === "successfactors_site") continue;
    const config = boardConfig({
      provider,
      board_identifier:
        provider === "oracle"
          ? "hexaware"
          : provider === "successfactors"
            ? "wipro"
            : "qa-board",
    });
    for (const empty of [false, true]) {
      const payload = empty
        ? provider === "lever"
          ? []
          : provider === "teamtailor"
            ? { items: [] }
            : provider === "smartrecruiters"
              ? { totalFound: 0, content: [] }
              : provider === "recruitee"
                ? { offers: [] }
                : provider === "bamboohr"
                  ? { result: [] }
                  : { jobs: [] }
        : provider === "greenhouse"
          ? { jobs: [{ id: 1, title: "QA" }] }
          : provider === "lever"
            ? [{ id: "qa", text: "QA" }]
            : provider === "workable"
              ? { jobs: [{ shortcode: "QA1234", title: "QA" }] }
              : provider === "teamtailor"
                ? { items: [{ id: "qa-1", title: "QA" }] }
                : provider === "smartrecruiters"
                  ? { totalFound: 1, content: [{ id: "qa-1", name: "QA" }] }
                  : provider === "recruitee"
                    ? { offers: [{ id: 1, title: "QA" }] }
                    : provider === "bamboohr"
                      ? { result: [{ id: "1", jobOpeningName: "QA" }] }
                      : {
                          jobs: [
                            {
                              title: "QA",
                              jobUrl: "https://jobs.ashbyhq.com/qa",
                            },
                          ],
                        };
      let calls = 0;
      const result = await testConnection(config, async (url, options) => {
        calls++;
        const expected = new URL(apiEndpoint(config));
        if (provider === "lever") {
          expected.searchParams.set("skip", "0");
          expected.searchParams.set("limit", "50");
        }
        expect(url).toBe(expected.href);
        expect(options.redirect).toBe("manual");
        expect(options.credentials).toBe("omit");
        if (provider === "oracle")
          return Response.json({
            items: [
              {
                TotalJobsCount: empty ? 0 : 1,
                requisitionList: empty ? [] : [{ Id: "12", Title: "Designer" }],
              },
            ],
          });
        if (provider === "successfactors") {
          expect(options.method).toBe("POST");
          return Response.json({
            totalJobs: empty ? 0 : 1,
            jobSearchResult: empty
              ? []
              : [
                  {
                    response: {
                      id: 1,
                      unifiedStandardTitle: "QA",
                      unifiedUrlTitle: "QA",
                    },
                  },
                ],
          });
        }
        return Response.json(payload);
      });
      expect(result.status).toBe("connected");
      expect(result.job_count).toBe(empty ? 0 : 1);
      expect(calls).toBe(1);
    }
  }
  const config = boardConfig({
    provider: "greenhouse",
    board_identifier: "qa",
  });
  for (const [status, code] of [
    [401, "ACCESS_DENIED"],
    [403, "ACCESS_DENIED"],
    [404, "NOT_FOUND"],
    [429, "PROVIDER_RATE_LIMIT"],
    [500, "PROVIDER_ERROR"],
    [503, "PROVIDER_ERROR"],
    [302, "REDIRECT_BLOCKED"],
  ] as const) {
    const result = await testConnection(
      config,
      async () =>
        new Response("PRIVATE_RAW_PAYLOAD", {
          status,
          headers: { Location: "http://169.254.169.254/metadata" },
        }),
    );
    expect(result.error_code).toBe(code);
    expect(JSON.stringify(result)).not.toContain("PRIVATE_RAW_PAYLOAD");
  }
  for (const [response, code] of [
    [
      new Response("not json", {
        headers: { "Content-Type": "application/json" },
      }),
      "INVALID_JSON",
    ],
    [Response.json({ jobs: [{ bad: "shape" }] }), "INVALID_RESPONSE"],
    [
      new Response("{}", { headers: { "Content-Type": "text/html" } }),
      "INVALID_CONTENT_TYPE",
    ],
    [
      new Response("{}", {
        headers: {
          "Content-Type": "application/json",
          "Content-Length": "99999999",
        },
      }),
      "RESPONSE_TOO_LARGE",
    ],
  ] as const) {
    expect(
      (await testConnection(config, async () => response)).error_code,
    ).toBe(code);
  }
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(100));
      controller.close();
    },
  });
  expect(
    (
      await testConnection(
        config,
        async () =>
          new Response(stream, {
            headers: { "Content-Type": "application/json" },
          }),
        { maxBytes: 50 },
      )
    ).error_code,
  ).toBe("RESPONSE_TOO_LARGE");
  expect(
    (
      await testConnection(config, async () => {
        throw new Error("PRIVATE_NETWORK_STACK");
      })
    ).error_code,
  ).toBe("NETWORK_ERROR");
  expect(
    (
      await testConnection(config, () => new Promise(() => {}), {
        timeoutMs: 20,
      })
    ).error_code,
  ).toBe("TIMEOUT");
  const slow = new ReadableStream<Uint8Array>({ start() {} });
  expect(
    (
      await testConnection(
        config,
        async () =>
          new Response(slow, {
            headers: { "Content-Type": "application/json" },
          }),
        { timeoutMs: 20 },
      )
    ).error_code,
  ).toBe("TIMEOUT");
  let called = false;
  await expect(
    testConnection(
      {
        provider: "greenhouse",
        board_identifier: "../../169.254.169.254",
        api_region: "global",
      },
      async () => {
        called = true;
        return Response.json({ jobs: [] });
      },
    ),
  ).rejects.toThrow();
  expect(called).toBe(false);
});

test("signed preview receipts cannot be changed, reused by another actor or applied to another endpoint", async () => {
  const config = boardConfig({ provider: "ashby", board_identifier: "qa" }),
    result = await testConnection(config, async () =>
      Response.json({ jobs: [] }),
    ),
    receipts = connectionReceipts(randomUUID()),
    actor = randomUUID(),
    token = receipts.issue(actor, config, result);
  expect(receipts.read(token, actor, config)).toEqual(result);
  expect(() => receipts.read(token, randomUUID(), config)).toThrow();
  expect(() =>
    receipts.read(token, actor, { ...config, board_identifier: "another" }),
  ).toThrow();
  expect(() => receipts.read(`x${token}`, actor, config)).toThrow();
  const now = Date.now;
  try {
    Date.now = () => now() + 300001;
    expect(() => receipts.read(token, actor, config)).toThrow();
  } finally {
    Date.now = now;
  }
});

test("boards persist across companies and providers, prevent duplicates, reset verification and enforce constraints", async ({
  context,
}) => {
  const actor = await account(context),
    request = context.request,
    first = await company(request),
    second = await company(request);
  const data = input(first.id),
    verification = await preview(request, data);
  let board = await create(request, data, verification.verification_receipt);
  expect(board.connection_status).toBe("connected");
  expect(board.status).toBe("verified");
  expect(board.last_test_job_count).toBe(1);
  expect(board.created_by).toBe(actor.id);
  await create(request, input(first.id, "lever"));
  await create(request, input(first.id, "ashby"));
  const duplicate = await request.post("/api/admin/boards", {
    headers: { origin },
    data: {
      ...data,
      company_id: second.id,
      board_identifier: data.board_identifier.toUpperCase(),
    },
  });
  expect(duplicate.status()).toBe(409);
  expect((await duplicate.json()).board.company_id).toBe(first.id);
  const old = board;
  const changed = input(first.id, "lever");
  const { company_id, ...edit } = changed;
  void company_id;
  let response = await request.patch(`/api/admin/boards/${board.id}`, {
    headers: { origin },
    data: { ...edit, expected_version: board.version },
  });
  expect(response.status()).toBe(200);
  board = await response.json();
  expect(board.connection_status).toBe("untested");
  expect(board.status).toBe("not_verified");
  expect(board.last_tested_at).toBeNull();
  expect(board.last_successful_test_at).toBeNull();
  expect(board.created_at).toBe(old.created_at);
  expect(board.api_url).toBe(apiEndpoint(changed));
  response = await request.post(`/api/admin/boards/${board.id}/test`, {
    headers: { origin },
    data: { expected_version: board.version },
  });
  expect(response.status(), await response.text()).toBe(200);
  board = (await response.json()).board;
  expect(board.connection_status).toBe("connected");
  expect(board.status).toBe("verified");
  // Fetch outcomes (as the sync worker records them) move the status: a fetch
  // that works connects the board, a failed one disconnects it, the next good
  // one reconnects it, and a passing test keeps a connected board connected.
  const fetched = async (column: string) => {
    await db.query(
      `update public.sync_board_settings set ${column}=clock_timestamp() where board_id=$1`,
      [board.id],
    );
    return (
      (await (
        await request.get(`/api/admin/boards/${board.id}`)
      ).json()) as CompanyBoard
    ).status;
  };
  expect(await fetched("last_fetch_ok_at")).toBe("connected");
  expect(await fetched("last_failed_at")).toBe("disconnected");
  expect(
    (
      await (
        await request.get(
          `/api/admin/boards?company_id=${first.id}&status=disconnected`,
        )
      ).json()
    ).items.map((item: CompanyBoard) => item.id),
  ).toEqual([board.id]);
  expect(await fetched("last_fetch_ok_at")).toBe("connected");
  response = await request.post(`/api/admin/boards/${board.id}/test`, {
    headers: { origin },
    data: { expected_version: board.version },
  });
  expect(response.status(), await response.text()).toBe(200);
  board = (await response.json()).board;
  expect(board.status).toBe("connected");
  response = await request.patch(`/api/admin/boards/${board.id}`, {
    headers: { origin },
    data: { is_enabled: false, expected_version: board.version },
  });
  expect(response.status()).toBe(200);
  board = await response.json();
  expect(board.connection_status).toBe("connected");
  expect(board.is_enabled).toBe(false);
  const list = await (
    await request.get(`/api/admin/boards?company_id=${first.id}`)
  ).json();
  expect(list.total).toBe(3);
  expect(list.summary.enabled).toBe(2);
  expect(
    (
      await request.patch(`/api/admin/boards/${board.id}`, {
        headers: { origin },
        data: { board_name: "stale", expected_version: old.version },
      })
    ).status(),
  ).toBe(409);
  const failureData = input(
      first.id,
      "greenhouse",
      `qa-not-found-${randomUUID()}`,
    ),
    failure = await preview(request, failureData),
    failed = await create(request, failureData, failure.verification_receipt);
  expect(failed.connection_status).toBe("failed");
  // A failed test on a board that never worked stays "not verified".
  expect(failed.status).toBe("not_verified");
  expect(failed.last_error_code).toBe("NOT_FOUND");
  expect(failed.last_test_job_count).toBeNull();
  const emptyData = input(second.id, "ashby", `qa-empty-${randomUUID()}`),
    emptyVerification = await preview(request, emptyData),
    emptyBoard = await create(
      request,
      emptyData,
      emptyVerification.verification_receipt,
    );
  expect(emptyBoard.connection_status).toBe("connected");
  expect(emptyBoard.last_test_job_count).toBe(0);
  const runtime = new Pool({
    ...config,
    options: "-c role=directapply_server",
  });
  try {
    await expect(
      runtime.query("delete from public.company_boards where id=$1", [
        board.id,
      ]),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      runtime.query(
        "update public.company_boards set connection_status='connected' where id=$1",
        [failed.id],
      ),
    ).rejects.toMatchObject({ code: "42501" });
    const client = await runtime.connect();
    try {
      await client.query("begin");
      await client.query("select set_config('directapply.actor_id',$1,true)", [
        actor.id,
      ]);
      await expect(
        client.query(
          "update public.company_boards set api_url='https://127.0.0.1' where id=$1",
          [board.id],
        ),
      ).rejects.toMatchObject({ code: "23514" });
      await client.query("rollback");
    } finally {
      client.release();
    }
    expect(
      (
        await db.query(
          "select relrowsecurity from pg_class where oid='public.company_boards'::regclass",
        )
      ).rows[0].relrowsecurity,
    ).toBe(true);
    const events = (
      await db.query(
        "select event from directapply_auth.security_audit_log where target_id=$1 order by created_at",
        [board.id],
      )
    ).rows.map((row) => row.event);
    expect(events).toContain("ats.board_created");
    expect(events).toContain("ats.board_updated");
    expect(events).toContain("ats.connection_test");
    expect(events).toContain("ats.board_disabled");
    expect(
      (
        await db.query(
          "select count(*)::int n from public.jobs where company_id=$1",
          [first.id],
        )
      ).rows[0].n,
    ).toBe(0);
  } finally {
    await runtime.end();
  }
});

test("board APIs deny unauthorized access, endpoint injection, forged verification and invalid mutations", async ({
  context,
  browser,
}) => {
  const anon = await browser.newContext({ baseURL: origin }),
    customer = await browser.newContext({ baseURL: origin });
  await account(customer, "user");
  const id = randomUUID();
  for (const client of [anon.request, customer.request])
    for (const [method, path] of [
      ["GET", "/api/admin/boards"],
      ["POST", "/api/admin/boards"],
      ["GET", `/api/admin/boards/${id}`],
      ["PATCH", `/api/admin/boards/${id}`],
      ["POST", `/api/admin/boards/${id}/test`],
      ["POST", "/api/admin/ats/test"],
    ]) {
      const response = await client.fetch(path, {
        method,
        headers: { origin },
        ...(method !== "GET" ? { data: {} } : {}),
      });
      expect(response.status()).toBe(client === anon.request ? 401 : 403);
    }
  const actor = await account(context),
    request = context.request,
    organization = await company(request),
    data = input(organization.id),
    board = await create(request, data);
  for (const field of [
    "api_url",
    "connection_status",
    "last_test_job_count",
    "created_by",
    "created_at",
    "id",
    "version",
  ]) {
    expect(
      (
        await request.post("/api/admin/boards", {
          headers: { origin },
          data: { ...data, [field]: "manipulated" },
        })
      ).status(),
    ).toBe(400);
  }
  for (const endpoint of [
    "http://127.0.0.1",
    "https://169.254.169.254",
    "https://api.lever.co.evil.test",
  ]) {
    expect(
      (
        await request.post("/api/admin/ats/test", {
          headers: { origin },
          data: { ...boardConfig(data), api_url: endpoint },
        })
      ).status(),
    ).toBe(400);
  }
  expect(
    (
      await request.post("/api/admin/boards", {
        headers: { origin },
        data: {
          ...input(organization.id),
          verification_receipt: "fake.connected.receipt",
        },
      })
    ).status(),
  ).toBe(400);
  const verified = await preview(request, data);
  expect(
    (
      await request.post("/api/admin/boards", {
        headers: { origin },
        data: {
          ...input(organization.id),
          verification_receipt: verified.verification_receipt,
        },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post("/api/admin/boards", {
        headers: { origin },
        data: input(randomUUID()),
      })
    ).status(),
  ).toBe(404);
  expect(
    (
      await request.patch(`/api/admin/boards/${board.id}`, {
        headers: { origin },
        data: { company_id: randomUUID(), expected_version: board.version },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.delete(`/api/admin/boards/${board.id}`, {
        headers: { origin },
      })
    ).status(),
  ).toBe(405);
  expect((await request.get("/api/admin/boards/not-valid")).status()).toBe(400);
  expect((await request.get(`/api/admin/boards/${id}`)).status()).toBe(404);
  expect(
    (
      await request.post("/api/admin/ats/test", {
        headers: { origin: "https://untrusted.test" },
        data: boardConfig(data),
      })
    ).status(),
  ).toBe(403);
  expect((await request.get("/api/admin/boards?page_size=9999")).status()).toBe(
    400,
  );
  await db.query(
    "update directapply_auth.\"user\" set role='user' where id=$1",
    [actor.id],
  );
  expect(
    (
      await request.post(`/api/admin/boards/${board.id}/test`, {
        headers: { origin },
        data: { expected_version: board.version },
      })
    ).status(),
  ).toBe(401);
  await anon.close();
  await customer.close();
});

test("durable ATS rate limits and database-wide concurrency cap hold across service instances", async ({
  context,
}) => {
  const actor = await account(context),
    request = context.request,
    data = boardConfig({ provider: "ashby", board_identifier: "qa-empty" });
  for (let i = 0; i < 10; i++)
    expect(
      (
        await request.post("/api/admin/ats/test", { headers: { origin }, data })
      ).status(),
    ).toBe(200);
  const limited = await request.post("/api/admin/ats/test", {
    headers: { origin },
    data,
  });
  expect(limited.status()).toBe(429);
  expect(limited.headers()["retry-after"]).toBe("60");
  await db.query(
    "delete from directapply_auth.\"rateLimit\" where key like 'ats:%'",
  );
  await db.query(
    'insert into directapply_auth."rateLimit"(key,count,"lastRequest") values(\'ats:global\',59,$1)',
    [Date.now()],
  );
  expect(
    (
      await request.post("/api/admin/ats/test", { headers: { origin }, data })
    ).status(),
  ).toBe(200);
  expect(
    (
      await request.post("/api/admin/ats/test", { headers: { origin }, data })
    ).status(),
  ).toBe(429);
  await db.query(
    "delete from directapply_auth.\"rateLimit\" where key like 'ats:%'",
  );
  const runtime = new Pool({
      ...config,
      options: "-c role=directapply_server",
      max: 8,
    }),
    repository = createBoardRepository(runtime);
  let started = 0,
    release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  try {
    const active = [0, 1, 2].map(() =>
      repository.withTestLimit(actor.id, async () => {
        started++;
        await gate;
        return true;
      }),
    );
    await expect.poll(() => started).toBe(3);
    await expect(
      createBoardRepository(runtime).withTestLimit(actor.id, async () => true),
    ).rejects.toMatchObject({ status: 429, code: "TEST_CONCURRENCY_LIMIT" });
    release();
    expect(await Promise.all(active)).toEqual([true, true, true]);
    expect(await repository.withTestLimit(actor.id, async () => true)).toBe(
      true,
    );
  } finally {
    release();
    await runtime.end();
  }
});

test("an SAP career site board needs only the careers domain", async ({
  context,
  page,
}) => {
  await account(context);
  const organization = await company(context.request),
    host = `careers-${randomUUID().slice(0, 8)}.example.com`;
  await page.goto(`/admin/companies/${organization.id}?tab=ats`);
  await page
    .getByRole("button", { name: "Add ATS Board", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("ATS provider", { exact: false }).click();
  await page
    .getByRole("option", { name: "SAP Career Site (by domain)", exact: true })
    .click();
  const domain = dialog.getByLabel("Careers domain", { exact: true });
  // Already read by the older SAP type.
  await domain.fill("careers.hcltech.com");
  await expect(dialog.getByText("already covered")).toBeVisible();
  await domain.fill(host);
  await expect(
    dialog.getByText(`Detected SAP Career Site (by domain) · ${host}`),
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: "Save as Not Verified", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const board = (
    await (
      await context.request.get(
        `/api/admin/boards?company_id=${organization.id}&provider=successfactors_site`,
      )
    ).json()
  ).items[0] as CompanyBoard;
  expect(board.board_identifier).toBe(host);
  expect(board.api_url).toBe(`https://${host}/sitemap.xml`);
  expect(board.board_url).toBe(`https://${host}/`);
});
test("administrator configures multiple providers, tests, edits, disables and reviews real global statistics", async ({
  context,
  page,
}, testInfo) => {
  await account(context);
  const organization = await company(context.request),
    marker = `qa-${randomUUID()}`;
  await page.goto(`/admin/companies/${organization.id}?tab=ats`);
  await expect(
    page.getByText("No ATS boards configured", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Add ATS Board", exact: true })
    .click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Add ATS Board", exact: true }),
  ).toBeFocused();
  for (const [provider, url, label] of [
    [
      "greenhouse",
      `https://job-boards.greenhouse.io/${marker}`,
      "Greenhouse QA",
    ],
    ["lever", `https://jobs.eu.lever.co/${marker}`, "Lever EU QA"],
    ["ashby", `https://jobs.ashbyhq.com/${marker}-empty`, "Ashby QA"],
  ]) {
    await page
      .getByRole("button", { name: "Add ATS Board", exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByText("Manual setup and endpoint", { exact: true })
      .click();
    await dialog.getByLabel("Board name", { exact: false }).fill(label);
    await dialog.getByLabel("Career page URL", { exact: true }).fill(url);
    await expect(
      dialog.getByLabel("ATS provider", { exact: false }),
    ).toHaveAttribute("data-value", provider);
    await expect(dialog.getByLabel("Generated API endpoint")).toHaveValue(
      new RegExp(
        provider === "lever"
          ? "api.eu.lever.co"
          : provider === "ashby"
            ? "api.ashbyhq.com"
            : "boards-api.greenhouse.io",
      ),
    );
    await dialog
      .getByRole("button", { name: "Test Connection", exact: true })
      .click();
    await expect(
      dialog.getByText("Connection successful", { exact: true }),
    ).toBeVisible();
    await dialog
      .getByRole("button", { name: "Save ATS Board", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: label, exact: true }),
    ).toBeVisible();
  }
  await page
    .getByRole("button", { name: "Edit Greenhouse QA", exact: true })
    .click();
  let dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Board identifier", { exact: false })
    .fill(`${marker}-updated`);
  await dialog
    .getByRole("button", { name: "Save Changes", exact: true })
    .click();
  await expect(page.locator(".ats-workspace > .cmp-notice")).toContainText(
    "not verified yet",
  );
  let board = (
    await (
      await context.request.get(
        `/api/admin/boards?company_id=${organization.id}&provider=greenhouse`,
      )
    ).json()
  ).items[0] as CompanyBoard;
  expect(board.connection_status).toBe("untested");
  await page
    .getByRole("button", { name: "Actions for Greenhouse QA", exact: true })
    .click();
  await page
    .getByRole("menuitem", { name: "Test connection", exact: true })
    .click();
  await expect(
    page.getByText("Connection successful", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Disable Greenhouse QA", exact: true })
    .click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Disable board", exact: true })
    .click();
  await expect(page.locator(".ats-workspace > .cmp-notice")).toContainText(
    "is now disabled",
  );
  await page
    .getByRole("button", { name: "Enable Greenhouse QA", exact: true })
    .click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Enable board", exact: true })
    .click();
  await expect(page.locator(".ats-workspace > .cmp-notice")).toContainText(
    "is now enabled",
  );
  await page.goto(
    `/admin/integrations?q=${encodeURIComponent(organization.name)}`,
  );
  await expect(page.locator(".ats-table tbody tr")).toHaveCount(3);
  await expect(
    page.getByRole("navigation", { name: "ATS board pagination" }),
  ).toContainText("3 matching boards");
  await page.getByRole("button", { name: "Ashby QA", exact: true }).click();
  dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Jobs in last successful test0");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  for (const width of [1920, 1440, 1280, 1024, 768, 390, 320]) {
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
      path: testInfo.outputPath(`ats-${width}.png`),
      fullPage: false,
    });
  }
  await page
    .getByRole("button", { name: "Add ATS Board", exact: true })
    .click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Find an existing company").fill(organization.name);
  await dialog.getByRole("button", { name: "Find companies" }).click();
  await expect(
    dialog.locator(`option[value="${organization.id}"]`),
  ).toHaveCount(1);
  await selectOption(dialog.getByLabel(/^Company \*/).last(), organization.id);
  await dialog.getByText("Manual setup and endpoint", { exact: true }).click();
  await dialog.getByLabel("Board name", { exact: false }).fill("Manual draft");
  await dialog
    .getByLabel("Board identifier", { exact: false })
    .fill(`qa-manual-${randomUUID()}`);
  await dialog
    .getByRole("button", { name: "Save as Not Verified", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goto("/admin/dashboard");
  const counts = await (
    await context.request.get("/api/admin/dashboard")
  ).json();
  await expect(page.locator(".adm-stat-value").last()).toHaveText(
    counts.summary.total.toLocaleString(),
  );
  await expect(
    page
      .locator(".adm-stat")
      .filter({
        has: page.getByRole("link", { name: "Manage jobs", exact: true }),
      })
      .locator(".adm-stat-value"),
  ).toHaveText(counts.jobs.total.toLocaleString());
  await expect(
    page
      .locator(".adm-stat")
      .filter({
        has: page.getByRole("link", {
          name: "View published jobs",
          exact: true,
        }),
      })
      .locator(".adm-stat-value"),
  ).toHaveText(counts.jobs.published.toLocaleString());
  board = (
    await (
      await context.request.get(
        `/api/admin/boards?company_id=${organization.id}&provider=greenhouse&q=${marker}`,
      )
    ).json()
  ).items[0];
  expect(board.is_enabled).toBe(true);
  expect(board.connection_status).toBe("connected");
});

test("method rows: connected while any page fetches, disconnected only when all fail", async () => {
  const boards = {
      total: 100,
      enabled: 100,
      not_verified: 0,
      verified: 100,
      connected: 0,
      disconnected: 0,
    },
    activity = {
      companies: 100,
      boards: 100,
      ok_24h: 0,
      partial_24h: 0,
      failed_24h: 0,
      not_fetched_24h: 100,
      ever_ok: 0,
      verified: 100,
    };
  const label = (change: Partial<typeof activity>, summary = boards) =>
    methodStatus(summary, { ...activity, ...change }).label;
  expect(methodStatus({ ...boards, total: 0 }, activity).label).toBe(
    "No boards",
  );
  // 1 of 100 pages fetched in the last 24 hours keeps the method connected.
  expect(label({ ok_24h: 1, failed_24h: 99, not_fetched_24h: 0 })).toBe(
    "Connected",
  );
  expect(label({ partial_24h: 1, failed_24h: 99, not_fetched_24h: 0 })).toBe(
    "Connected",
  );
  // All 100 attempted pages failed: disconnected.
  expect(label({ failed_24h: 100, not_fetched_24h: 0 })).toBe("Disconnected");
  // Pages not attempted in 24 hours don't count toward the failures.
  expect(label({ failed_24h: 1, not_fetched_24h: 99, ever_ok: 50 })).toBe(
    "Disconnected",
  );
  // Nothing attempted in 24 hours is never "Disconnected".
  expect(label({ ever_ok: 3 })).toBe("Connected");
  expect(label({})).toBe("Verified");
  expect(
    label({ verified: 0 }, { ...boards, verified: 0, not_verified: 100 }),
  ).toBe("Not verified");
  // An older server without activity falls back to the board counts.
  expect(methodStatus({ ...boards, connected: 1 }, undefined).label).toBe(
    "Connected",
  );
  expect(methodStatus(boards, undefined).label).toBe("Verified");
  // Board status function: tests and fetch outcomes, latest first.
  const at = (minutes: number) =>
    new Date(Date.parse("2026-12-22T00:00:00Z") + minutes * 60000);
  const status = async (
    test: string,
    tested: number | null,
    passed: number | null,
    ok: number | null,
    failed: number | null,
  ) =>
    (
      await db.query("select public.board_status($1,$2,$3,$4,$5) s", [
        test,
        tested === null ? null : at(tested),
        passed === null ? null : at(passed),
        ok === null ? null : at(ok),
        failed === null ? null : at(failed),
      ])
    ).rows[0].s;
  expect(await status("untested", null, null, null, null)).toBe("not_verified");
  expect(await status("failed", 1, null, null, null)).toBe("not_verified");
  expect(await status("connected", 1, 1, null, null)).toBe("verified");
  expect(await status("connected", 1, 1, 2, null)).toBe("connected");
  expect(await status("connected", 1, 1, 2, 3)).toBe("disconnected");
  expect(await status("connected", 1, 1, 4, 3)).toBe("connected");
  // A later passing test keeps a connected board connected, and a disconnected
  // one becomes verified again until it fetches.
  expect(await status("connected", 5, 5, 4, 3)).toBe("connected");
  expect(await status("connected", 5, 5, 2, 3)).toBe("verified");
  // A failed test disconnects a board that once passed.
  expect(await status("failed", 5, 1, null, null)).toBe("disconnected");
  expect(await status("failed", 5, 1, 4, null)).toBe("disconnected");
  // The counting query runs on the migrated schema and returns every method once.
  const ids = Object.keys(providers);
  const rows = (await db.query(methodActivitySql, [ids])).rows;
  expect(rows.map((row) => row.provider).sort()).toEqual([...ids].sort());
  for (const row of rows)
    expect(row.boards).toBe(
      row.ok_24h + row.partial_24h + row.failed_24h + row.not_fetched_24h,
    );
});
