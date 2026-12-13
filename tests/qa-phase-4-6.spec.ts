import { testOrigin, testDatabasePort } from "./qa-env";
import { test, expect, type BrowserContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { createBoardRepository } from "../server/ats/repository";
import { createApi } from "../server/auth";
import type { CompanyBoard } from "../src/shared/ats";
import { validateCompany } from "../src/shared/companies";
import { requestAtsJson } from "../server/ats/http";

const origin = testOrigin;
const db = new Pool({
  host: "127.0.0.1",
  port: testDatabasePort,
  database: "postgres",
  user: "postgres",
  password: process.env.DIRECTAPPLY_TEST_DB_PASSWORD,
});
test.beforeEach(async () => {
  await db.query('delete from directapply_auth."rateLimit"');
});
test.afterAll(async () => {
  await db.end();
});
async function admin(context: BrowserContext) {
  const email = randomUUID() + "@example.test",
    password = randomUUID() + "Aa1!";
  const signup = await context.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: { name: "Integration QA", email, password },
  });
  expect(signup.status()).toBe(200);
  const { user } = await signup.json();
  await db.query(
    'update directapply_auth."user" set role=\'admin\',"emailVerified"=true where id=$1',
    [user.id],
  );
  return { email, password, id: user.id as string };
}

test("company field boundaries and exact outbound ATS allowlists reject malformed inputs", async () => {
  const required = {
    name: "  Société   日本 QA  ",
    website_url: " https://www.example.com/about#team ",
  };
  const valid = validateCompany({
    ...required,
    careers_url: "https://example.com/careers",
    logo_url: "https://example.com/logo.svg",
    description: "About",
    industry: " Research ",
    company_size: "11-50",
    headquarters_city: " Pune ",
    headquarters_country: " India ",
    linkedin_url: "https://www.linkedin.com/company/example",
    internal_notes: "Admin only",
  });
  expect(valid.fields).toEqual({});
  expect(valid.data).toMatchObject({
    name: "Société 日本 QA",
    website_url: "https://www.example.com/about",
    status: "active",
    industry: "Research",
  });
  expect(validateCompany(required).fields).toEqual({});
  for (const bad of [
    { name: "" },
    { website_url: "" },
    { name: "x".repeat(201) },
    { website_url: "not a URL" },
    { careers_url: "javascript:alert(1)" },
    { logo_url: "data:image/svg+xml,bad" },
    { linkedin_url: "https://linkedin.com.evil.test/company/example" },
    { company_size: "unknown" },
  ]) {
    expect(
      Object.keys(validateCompany({ ...required, ...bad }).fields).length,
    ).toBeGreaterThan(0);
  }
  for (const endpoint of [
    "http://boards-api.greenhouse.io/v1/boards/qa/jobs",
    "https://localhost/",
    "https://127.0.0.1/",
    "https://10.0.0.1/",
    "https://169.254.169.254/latest/meta-data/",
    "file:///etc/passwd",
    "https://api.lever.co.evil.test/",
    "https://api.lever.co:444/",
    "https://user:password@api.lever.co/",
  ]) {
    let called = false;
    await expect(
      requestAtsJson(endpoint, async () => {
        called = true;
        return Response.json([]);
      }),
    ).rejects.toThrow();
    expect(called).toBe(false);
  }
});

test("complete company-to-preview UI workflow preserves database records and real dashboard counts at six widths", async ({
  context,
  page,
}, info) => {
  const actor = await admin(context),
    marker = randomUUID();
  page.setDefaultTimeout(10000);
  const errors: string[] = [];
  let signedIn = false;
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    // The signed-out login page probes this protected endpoint by design.
    const expectedDenial =
      !signedIn &&
      message.location().url === origin + "/api/admin/session" &&
      message.text().includes("401");
    if (message.type() === "error" && !expectedDenial)
      errors.push(message.text());
  });
  await page.goto("/admin/login");
  await page.getByLabel("Email", { exact: false }).fill(actor.email);
  await page.getByLabel("Password", { exact: true }).fill(actor.password);
  await page
    .getByRole("button", { name: "Sign in to admin", exact: true })
    .click();
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  signedIn = true;
  await page.goto("/admin/companies/new");
  await page.getByLabel(/^Company name/).fill("Full workflow " + marker);
  await page
    .getByLabel(/^Official website URL/)
    .fill(`https://${marker}.example.com`);
  await page.getByRole("button", { name: "Save Company", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/companies\/[0-9a-f-]+$/);
  const id = page.url().split("/").pop()!;
  expect(
    (
      await db.query(
        "select created_by,status from public.companies where id=$1",
        [id],
      )
    ).rows[0],
  ).toMatchObject({ created_by: actor.id, status: "active" });
  await page
    .getByRole("tab", { name: "ATS Configuration", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Add ATS Board", exact: true })
    .click();
  let dialog = page.getByRole("dialog");
  await dialog.getByText("Manual setup and endpoint", { exact: true }).click();
  await dialog
    .getByLabel("Board name", { exact: false })
    .fill("Full workflow board");
  await dialog
    .getByLabel("Career page URL", { exact: true })
    .fill(`https://job-boards.greenhouse.io/preview-${marker}`);
  await expect(
    dialog.getByLabel("ATS provider", { exact: false }),
  ).toHaveAttribute("data-value", "greenhouse");
  await expect(dialog.getByLabel("Generated API endpoint")).toHaveValue(
    `https://boards-api.greenhouse.io/v1/boards/preview-${marker}/jobs`,
  );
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
    await expect
      .poll(
        async () => {
          const bounds = await dialog.boundingBox();
          return (
            !!bounds && bounds.x >= 0 && bounds.x + bounds.width <= width + 1
          );
        },
        { message: "Dialog fits once viewport motion settles" },
      )
      .toBe(true);
    await page.screenshot({ path: info.outputPath(`board-form-${width}.png`) });
  }
  await dialog
    .getByRole("button", { name: "Test Connection", exact: true })
    .click();
  await expect(
    dialog.getByText("Connection successful", { exact: true }),
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: "Save ATS Board", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  const board = (
    await (
      await context.request.get(`/api/admin/boards?company_id=${id}`)
    ).json()
  ).items[0] as CompanyBoard;
  expect(board).toMatchObject({
    company_id: id,
    created_by: actor.id,
    connection_status: "connected",
  });
  await page.goto(
    `/admin/integrations?q=${encodeURIComponent("Full workflow " + marker)}`,
  );
  await expect(
    page.getByRole("button", { name: "Full workflow board", exact: true }),
  ).toBeVisible();
  const before = await (
    await context.request.get("/api/admin/dashboard")
  ).json();
  const samples = [];
  for (const path of [
    "/api/admin/companies?page_size=10",
    "/api/admin/companies?q=" + marker + "&page_size=10",
    "/api/admin/companies?page=2&page_size=10",
  ]) {
    const start = performance.now(),
      response = await context.request.get(path);
    const body = await response.json();
    expect(response.status()).toBe(200);
    expect(body.items.length).toBeLessThanOrEqual(10);
    samples.push({
      path,
      ms: performance.now() - start,
      rows: body.items.length,
    });
  }
  await info.attach("company-api-timings", {
    body: JSON.stringify(samples),
    contentType: "application/json",
  });
  await page
    .getByRole("button", { name: "Actions for Full workflow board" })
    .click();
  await page.getByRole("menuitem", { name: "Fetch Jobs", exact: true }).click();
  dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: "Extraction completed" }),
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: "Platform engineer", exact: true })
    .click();
  await expect(
    dialog.getByText("Build reliable services.", { exact: true }),
  ).toBeVisible();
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
    await expect
      .poll(
        async () => {
          const bounds = await dialog.boundingBox();
          return (
            !!bounds && bounds.x >= 0 && bounds.x + bounds.width <= width + 1
          );
        },
        { message: "Preview fits once viewport motion settles" },
      )
      .toBe(true);
    await page.screenshot({ path: info.outputPath(`preview-${width}.png`) });
  }
  await dialog.getByLabel("Search title or location").fill("berlin");
  await expect(
    dialog.getByRole("button", { name: "Operations lead", exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Platform engineer", exact: true }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Actions for Full workflow board" }),
  ).toBeFocused();
  const after = await (
    await context.request.get("/api/admin/dashboard")
  ).json();
  expect(after.summary).toEqual(before.summary);
  expect(after.boards).toEqual(before.boards);
  expect(
    after.extraction_activity.some(
      (event: { event: string }) => event.event === "ats.extraction_success",
    ),
  ).toBe(true);
  expect(
    (
      await db.query(
        "select count(*)::int n from public.jobs where company_id=$1",
        [id],
      )
    ).rows[0].n,
  ).toBe(0);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Full workflow board", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goto("/admin/dashboard");
  for (const [title, value] of [["Stored jobs", after.jobs.total]] as const) {
    await expect(
      page.locator(".adm-stat").filter({
        has: page.locator("h2").filter({ hasText: title }),
      }),
    ).toContainText(value.toLocaleString());
  }
  await expect(
    page
      .locator(".adm-overview-strip > span")
      .filter({ hasText: "Newly discovered today" })
      .locator("strong"),
  ).toHaveText(after.jobs.discovered_today.toLocaleString());
  expect(errors).toEqual([]);
});

test("extraction leases cap cross-instance work, separate actors, and release after provider errors", async () => {
  const runtime = new Pool({
    host: "127.0.0.1",
    port: testDatabasePort,
    database: "postgres",
    user: "postgres",
    password: process.env.DIRECTAPPLY_TEST_DB_PASSWORD,
    options: "-c role=directapply_server",
  });
  const one = createBoardRepository(runtime),
    two = createBoardRepository(runtime);
  const actor = randomUUID(),
    otherActor = randomUUID();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started = 0;
  const pending: Promise<unknown>[] = [];
  try {
    pending.push(
      one.withTestLimit(
        actor,
        async () => {
          started++;
          await gate;
        },
        "board-a",
      ),
    );
    pending.push(
      two.withTestLimit(
        otherActor,
        async () => {
          started++;
          await gate;
        },
        "board-b",
      ),
    );
    await expect.poll(() => started).toBe(2);
    await expect(
      one.withTestLimit(randomUUID(), async () => {}, "board-c"),
    ).rejects.toMatchObject({ code: "EXTRACTION_CONCURRENCY_LIMIT" });
    await expect(
      two.withTestLimit(randomUUID(), async () => {}, "board-a"),
    ).rejects.toMatchObject({ code: "EXTRACTION_IN_PROGRESS" });
    release();
    await Promise.all(pending);
    await expect(
      one.withTestLimit(
        actor,
        async () => {
          throw new Error("simulated provider failure");
        },
        "board-a",
      ),
    ).rejects.toThrow("simulated provider failure");
    await expect(
      two.withTestLimit(actor, async () => "released", "board-a"),
    ).resolves.toBe("released");
    await db.query('delete from directapply_auth."rateLimit"');
    for (let i = 0; i < 5; i++)
      await one.withTestLimit(actor, async () => {}, "board-a");
    await expect(
      two.withTestLimit(actor, async () => {}, "board-a"),
    ).rejects.toMatchObject({ code: "EXTRACTION_RATE_LIMIT" });
    await expect(
      two.withTestLimit(otherActor, async () => "independent", "board-a"),
    ).resolves.toBe("independent");
  } finally {
    release();
    await Promise.allSettled(pending);
    await runtime.end();
  }
});

test("pending extraction rechecks company eligibility, board version and revoked sessions before exposing jobs", async ({
  context,
}) => {
  const actor = await admin(context);
  const runtime = new Pool({
    host: "127.0.0.1",
    port: testDatabasePort,
    user: "postgres",
    database: "postgres",
    password: process.env.DIRECTAPPLY_TEST_DB_PASSWORD,
    options: "-c role=directapply_server",
    max: 4,
  });
  let release!: () => void, started!: () => void;
  let gate = Promise.resolve(),
    waiting = Promise.resolve();
  const api = createApi(
    runtime,
    origin,
    randomUUID() + randomUUID(),
    async () => {},
    undefined,
    async (endpoint) => {
      if (endpoint.includes("content=true")) {
        started();
        await gate;
      }
      return Response.json({ jobs: [{ id: 1, title: "PRIVATE_PENDING_JOB" }] });
    },
  );
  let cookie = "";
  async function call(path: string, data?: unknown, method = "POST") {
    return api(
      new Request(origin + path, {
        method,
        headers: { origin, cookie, "Content-Type": "application/json" },
        ...(data ? { body: JSON.stringify(data) } : {}),
      }),
    );
  }
  let pending: Promise<Response> | undefined;
  try {
    const login = await call("/api/auth/sign-in/email", actor);
    expect(login.status).toBe(200);
    cookie = login.headers
      .getSetCookie()
      .map((part) => part.split(";")[0])
      .join("; ");
    const created = await call("/api/admin/companies", {
      name: "Revalidation QA",
      website_url: `https://${randomUUID()}.example.com`,
    });
    expect(created.status).toBe(201);
    let company = await created.json();
    const boardCreated = await call("/api/admin/boards", {
      company_id: company.id,
      board_name: "Revalidation board",
      provider: "greenhouse",
      api_region: "global",
      board_identifier: randomUUID(),
      is_enabled: true,
      board_url: "",
    });
    expect(boardCreated.status).toBe(201);
    let board = await boardCreated.json();
    async function verifyBoard() {
      const response = await call(`/api/admin/boards/${board.id}/test`, {
        expected_version: board.version,
      });
      expect(response.status).toBe(200);
      board = (await response.json()).board;
    }
    function begin() {
      gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      waiting = new Promise<void>((resolve) => {
        started = resolve;
      });
      return call(`/api/admin/boards/${board.id}/extract`, {
        expected_version: board.version,
      });
    }
    await verifyBoard();
    pending = begin();
    await waiting;
    company = await (
      await call(
        `/api/admin/companies/${company.id}`,
        { status: "inactive", expected_version: company.version },
        "PATCH",
      )
    ).json();
    release();
    let response = await pending;
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: "COMPANY_INACTIVE" });
    company = await (
      await call(
        `/api/admin/companies/${company.id}`,
        { status: "active", expected_version: company.version },
        "PATCH",
      )
    ).json();
    pending = begin();
    await waiting;
    board = await (
      await call(
        `/api/admin/boards/${board.id}`,
        {
          board_name: "Edited while fetching",
          expected_version: board.version,
        },
        "PATCH",
      )
    ).json();
    release();
    response = await pending;
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: "STALE_VERSION" });
    pending = begin();
    await waiting;
    await db.query(
      "update directapply_auth.\"user\" set role='user' where id=$1",
      [actor.id],
    );
    release();
    response = await pending;
    expect(response.status).toBe(401);
    expect(await response.text()).not.toContain("PRIVATE_PENDING_JOB");
  } finally {
    release?.();
    if (pending) await pending;
    await runtime.end();
  }
});

test("failed configuration recovers and company or board status preserves relationships and extraction eligibility", async ({
  context,
}) => {
  const actor = await admin(context),
    req = context.request;
  expect(
    (
      await req.post("/api/auth/sign-in/email", {
        headers: { origin },
        data: actor,
      })
    ).status(),
  ).toBe(200);
  const companyResponse = await req.post("/api/admin/companies", {
    headers: { origin },
    data: {
      name: "Recovery QA",
      website_url: `https://${randomUUID()}.example.com`,
    },
  });
  expect(companyResponse.status()).toBe(201);
  let company = await companyResponse.json();
  const response = await req.post("/api/admin/boards", {
    headers: { origin },
    data: {
      company_id: company.id,
      board_name: "Recoverable board",
      provider: "greenhouse",
      api_region: "global",
      board_identifier: "not-found-" + randomUUID(),
      board_url: "",
      is_enabled: true,
    },
  });
  expect(response.status()).toBe(201);
  let board = await response.json();
  const extract = () =>
    req.post(`/api/admin/boards/${board.id}/extract`, {
      headers: { origin },
      data: { expected_version: board.version },
    });
  async function verify() {
    const tested = await req.post(`/api/admin/boards/${board.id}/test`, {
      headers: { origin },
      data: { expected_version: board.version },
    });
    expect(tested.status()).toBe(200);
    board = (await tested.json()).board;
  }
  async function boardPatch(data: Record<string, unknown>) {
    const edited = await req.patch(`/api/admin/boards/${board.id}`, {
      headers: { origin },
      data: { ...data, expected_version: board.version },
    });
    expect(edited.status()).toBe(200);
    board = await edited.json();
  }
  async function companyStatus(status: string) {
    const edited = await req.patch(`/api/admin/companies/${company.id}`, {
      headers: { origin },
      data: { status, expected_version: company.version },
    });
    expect(edited.status()).toBe(200);
    company = await edited.json();
  }
  await verify();
  expect(board.connection_status).toBe("failed");
  expect((await (await extract()).json()).code).toBe("BOARD_UNVERIFIED");
  await boardPatch({
    provider: "greenhouse",
    board_identifier: "preview-recovered-" + randomUUID(),
    api_region: "global",
    board_url: "",
  });
  expect(board.connection_status).toBe("untested");
  await verify();
  expect(board.connection_status).toBe("connected");
  await boardPatch({ is_enabled: false });
  expect((await (await extract()).json()).code).toBe("BOARD_DISABLED");
  await boardPatch({ is_enabled: true });
  await companyStatus("inactive");
  expect((await (await extract()).json()).code).toBe("COMPANY_INACTIVE");
  await companyStatus("active");
  expect((await (await extract()).json()).status).toBe("success");
  expect(
    (
      await db.query(
        "select company_id,connection_status,is_enabled from public.company_boards where id=$1",
        [board.id],
      )
    ).rows[0],
  ).toEqual({
    company_id: company.id,
    connection_status: "connected",
    is_enabled: true,
  });
});
