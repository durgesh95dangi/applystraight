import { testOrigin, testDatabasePort } from "./qa-env";
import { test, expect, type BrowserContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { readFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createApi } from "../server/auth";

const origin = testOrigin;
const databaseConfig = {
  host: "127.0.0.1",
  port: testDatabasePort,
  user: "postgres",
  database: "postgres",
  password: process.env.DIRECTAPPLY_TEST_DB_PASSWORD,
};
const db = new Pool(databaseConfig);
const execute = promisify(execFile);
test.afterAll(async () => {
  await db.end();
});
// Each case exercises the real limiter independently. These rows belong only
// to the disposable test cluster; production rate limiting is never disabled.
test.beforeEach(async () => {
  await db.query('delete from directapply_auth."rateLimit"');
});
test.afterEach(async () => {
  await db.query('delete from directapply_auth."rateLimit"');
});

async function signIn(
  context: BrowserContext,
  email: string,
  password: string,
) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const response = await context.request.post("/api/auth/sign-in/email", {
      headers: { origin },
      data: { email, password },
    });
    if (response.status() !== 429) {
      expect(response.status()).toBe(200);
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 11000));
  }
  throw new Error("Sign-in remained rate limited");
}

async function register(
  context: BrowserContext,
  role: "admin" | "user" = "user",
) {
  const email = `${randomUUID()}@example.test`;
  const password = randomUUID() + "Aa1!";
  const response = await context.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: {
      email,
      password,
      name: "Admin Security Test",
      data: { role: "admin" },
    },
  });
  expect(response.status()).toBe(200);
  const { user } = await response.json();
  expect(user.role).toBe("user");
  const stored = (
    await db.query(
      'select role, banned from directapply_auth."user" where id=$1',
      [user.id],
    )
  ).rows[0];
  expect(stored).toEqual({ role: "user", banned: false });
  // Only fixtures in this isolated local database bypass email verification.
  // The existing auth suite exercises real captured verification links.
  await db.query(
    'update directapply_auth."user" set "emailVerified"=true, role=$1 where id=$2',
    [role, user.id],
  );
  return { id: user.id as string, email, password };
}

test("anonymous requests cannot access admin documents or either API namespace", async ({
  request,
}) => {
  for (const path of [
    "/admin",
    "/admin/dashboard",
    "/admin/dashboard/",
    "/admin%2Fdashboard",
    "/admin/companies",
  ]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status()).toBe(302);
    expect(response.headers().location).toBe(origin + "/admin/login");
    expect(response.headers()["cache-control"]).toBe("no-store");
  }
  expect((await request.get("/admin/login")).status()).toBe(200);
  for (const path of [
    "/api/admin/session",
    "/api/admin/future",
    "/api/auth/admin/list-users",
  ]) {
    expect((await request.get(path)).status()).toBe(401);
  }
  expect(
    (
      await request.post("/api/auth/admin/set-role", {
        data: { userId: randomUUID(), role: "admin" },
      })
    ).status(),
  ).toBe(401);
});

test("public signup is user-only and customers cannot promote themselves or enter admin", async ({
  context,
  page,
}) => {
  const attemptedEmail = `${randomUUID()}@example.test`;
  const escalation = await context.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: {
      name: "Escalation",
      email: attemptedEmail,
      password: randomUUID(),
      role: "admin",
    },
  });
  expect(escalation.status()).toBe(400);
  expect(
    (
      await db.query('select id from directapply_auth."user" where email=$1', [
        attemptedEmail,
      ])
    ).rowCount,
  ).toBe(0);
  const user = await register(context);
  await signIn(context, user.email, user.password);
  expect((await context.request.get("/api/admin/session")).status()).toBe(403);
  expect((await context.request.get("/api/admin/future")).status()).toBe(403);
  expect((await context.request.get("/admin/dashboard")).status()).toBe(403);
  for (const path of [
    "/api/auth/admin/set-role",
    "/api/auth/admin/update-user",
    "/api/auth/update-user",
  ]) {
    const response = await context.request.post(path, {
      headers: { origin },
      data: { userId: user.id, role: "admin", data: { role: "admin" } },
    });
    expect(response.status()).toBe(403);
  }
  expect(
    (
      await db.query('select role from directapply_auth."user" where id=$1', [
        user.id,
      ])
    ).rows[0].role,
  ).toBe("user");
  await page.goto("/admin/login");
  await page.getByLabel("Email address").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign in to admin" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "does not have administrator access",
  );
  await expect(page).toHaveURL(/admin\/login$/);
  expect((await context.request.get("/api/admin/session")).status()).toBe(401);
});

test("admin login, secure sessions, logout, expiry, bans and role revocation are enforced", async ({
  context,
  page,
  browser,
}, testInfo) => {
  const user = await register(context, "admin");
  // The final-admin protection must remain enabled while this case exercises
  // banning and demoting a different administrator in the disposable cluster.
  const spareContext = await browser.newContext({ baseURL: origin });
  try {
    await register(spareContext, "admin");
  } finally {
    await spareContext.close();
  }
  // Let any limiter exercised by preceding tests expire before testing the UI.
  await new Promise((resolve) => setTimeout(resolve, 11000));
  await page.goto("/admin/login");
  await page.screenshot({
    path: testInfo.outputPath("admin-login.png"),
    fullPage: true,
  });
  await page.getByLabel("Email address").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign in to admin" }).click();
  await expect(page).toHaveURL(/admin\/dashboard$/);
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true, level: 1 }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Open account menu", exact: true })
    .click();
  await expect(
    page.getByRole("menu").getByText(user.email, { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("menu").getByText("admin", { exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.screenshot({
    path: testInfo.outputPath("admin-dashboard.png"),
    fullPage: true,
  });
  const response = await context.request.get("/api/admin/session");
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toBe("no-store");
  expect(await response.json()).toEqual({
    authorized: true,
    user: {
      id: user.id,
      name: "Admin Security Test",
      email: user.email,
      role: "admin",
    },
  });
  const sessionCookie = (await context.cookies()).find((cookie) =>
    cookie.name.includes("session_token"),
  )!;
  expect(sessionCookie.httpOnly).toBe(true);
  expect(sessionCookie.sameSite).toBe("Lax");
  for (const path of [
    "/api/auth/admin/set-role",
    "/api/auth/admin/create-user",
    "/api/auth/admin/impersonate-user",
  ]) {
    expect(
      (
        await context.request.post(path, {
          headers: { origin },
          data: { userId: user.id, role: "admin" },
        })
      ).status(),
    ).toBe(403);
  }
  expect(
    (
      await context.request.post("/api/admin/future", {
        headers: { origin: "https://attacker.example" },
        data: {},
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await context.request.post("/api/auth/sign-out", {
        headers: { origin: "https://attacker.example" },
      })
    ).status(),
  ).toBe(403);
  expect((await context.request.get("/api/admin/session")).status()).toBe(200);

  const replay = await browser.newContext({
    baseURL: origin,
    storageState: await context.storageState(),
  });
  await page
    .getByRole("button", { name: "Open account menu", exact: true })
    .click();
  await page.getByRole("menuitem", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/admin\/login$/);
  expect((await replay.request.get("/api/admin/session")).status()).toBe(401);
  await replay.close();

  await signIn(context, user.email, user.password);
  await db.query(
    'update directapply_auth.session set "expiresAt"=now()-interval \'1 second\' where "userId"=$1',
    [user.id],
  );
  expect((await context.request.get("/api/admin/session")).status()).toBe(401);
  expect(
    (
      await context.request.get("/admin/dashboard", { maxRedirects: 0 })
    ).status(),
  ).toBe(302);

  await signIn(context, user.email, user.password);
  await db.query('update directapply_auth."user" set banned=true where id=$1', [
    user.id,
  ]);
  expect((await context.request.get("/api/admin/session")).status()).toBe(403);
  await db.query(
    'update directapply_auth."user" set banned=false where id=$1',
    [user.id],
  );
  expect((await context.request.get("/api/admin/session")).status()).toBe(200);
  await db.query(
    "update directapply_auth.\"user\" set role='user' where id=$1",
    [user.id],
  );
  expect((await context.request.get("/api/admin/session")).status()).toBe(401);
  expect(
    (
      await db.query(
        'select count(*)::int as n from directapply_auth.session where "userId"=$1',
        [user.id],
      )
    ).rows[0].n,
  ).toBe(0);
  await signIn(context, user.email, user.password);
  expect((await context.request.get("/api/admin/session")).status()).toBe(403);
  expect((await context.request.get("/admin/dashboard")).status()).toBe(403);
});

test("restricted database roles, direct service calls and HTTPS cookies enforce security", async ({
  context,
}) => {
  const user = await register(context, "admin");
  const runtime = new Pool({
    ...databaseConfig,
    options: "-c role=directapply_server",
  });
  try {
    await expect(
      runtime.query(
        "update directapply_auth.\"user\" set role='user' where id=$1",
        [user.id],
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      runtime.query(
        "insert into directapply_auth.\"user\" (name,email,role) values ('Escalation',$1,'admin')",
        [`${randomUUID()}@example.test`],
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      runtime.query("select * from directapply_auth.security_audit_log"),
    ).rejects.toMatchObject({ code: "42501" });
    const api = createApi(
      runtime,
      "https://directapply.example",
      "test-only-secret-" + randomUUID(),
      async () => {},
    );
    await expect(api.requireAdmin(new Headers())).rejects.toMatchObject({
      status: 401,
    });
    const login = await api(
      new Request("https://directapply.example/api/auth/sign-in/email", {
        method: "POST",
        headers: {
          origin: "https://directapply.example",
          "Content-Type": "application/json",
          "cf-connecting-ip": "192.0.2.33",
        },
        body: JSON.stringify({ email: user.email, password: user.password }),
      }),
    );
    expect(login.status).toBe(200);
    const cookies = login.headers.getSetCookie();
    expect(
      cookies.some(
        (cookie) =>
          cookie.includes("session_token") &&
          /; Secure/i.test(cookie) &&
          /; HttpOnly/i.test(cookie) &&
          /; SameSite=Lax/i.test(cookie),
      ),
    ).toBe(true);
    const cookieHeader = cookies
      .map((cookie) => cookie.split(";")[0])
      .join("; ");
    expect(
      (await api.requireAdmin(new Headers({ cookie: cookieHeader }))).id,
    ).toBe(user.id);
    await db.query(
      "update directapply_auth.\"user\" set role='user' where id=$1",
      [user.id],
    );
    await expect(
      api.requireAdmin(new Headers({ cookie: cookieHeader })),
    ).rejects.toMatchObject({ status: 401 });
    const denied = await runtime
      .query(
        "select has_schema_privilege('anon','directapply_auth','USAGE') as browser_usage",
      )
      .catch(() => null);
    if (denied) expect(denied.rows[0].browser_usage).toBe(false);
  } finally {
    await runtime.end();
  }
  const auditText = JSON.stringify(
    (await db.query("select * from directapply_auth.security_audit_log")).rows,
  );
  expect(auditText).not.toContain(user.password);
  expect(auditText).not.toContain(user.email);
  expect(auditText).not.toContain("session_token");
});

test("forward migration preserves accounts and operator assignment requires identity confirmation", async () => {
  const name = "directapply_upgrade_" + randomUUID().replaceAll("-", "");
  await db.query(`create database "${name}"`);
  const upgrade = new Pool({ ...databaseConfig, database: name });
  const id = randomUUID(),
    email = `${randomUUID()}@example.test`,
    token = randomUUID();
  const connection = `postgresql://postgres:${databaseConfig.password}@127.0.0.1:${testDatabasePort}/${name}`;
  const env = { ...process.env, DATABASE_URL: connection };
  try {
    const foundation = await readFile(
      new URL(
        "../database/migrations/20261129140113_better_auth.sql",
        import.meta.url,
      ),
      "utf8",
    );
    await upgrade.query(foundation);
    await upgrade.query(
      'insert into directapply_auth."user" (id,name,email,"emailVerified") values ($1,\'Existing account\',$2,true)',
      [id, email],
    );
    await upgrade.query(
      'insert into directapply_auth.session ("userId",token,"expiresAt") values ($1,$2,now()+interval \'1 day\')',
      [id, token],
    );
    await execute(process.execPath, ["scripts/migrate.mjs"], { env });
    await execute(process.execPath, ["scripts/migrate.mjs"], { env });
    expect(
      (await upgrade.query('select id,role from directapply_auth."user"')).rows,
    ).toEqual([{ id, role: "user" }]);
    expect(
      (await upgrade.query("select id from public.profiles")).rows,
    ).toEqual([{ id }]);
    expect(
      (await upgrade.query("select token from directapply_auth.session")).rows,
    ).toEqual([{ token }]);
    const args = ["scripts/admin-role.mjs", "--user-id", id, "--role", "admin"];
    const inspect = await execute(process.execPath, args, { env });
    expect(inspect.stdout).toContain("Inspection only");
    const lookup = await execute(
      process.execPath,
      ["scripts/admin-role.mjs", "--email", email],
      { env },
    );
    expect(lookup.stdout).toContain(id);
    expect(lookup.stdout).toContain("Inspection only");
    await expect(
      execute(
        process.execPath,
        ["scripts/admin-role.mjs", "--email", email, "--confirm-email", email],
        { env },
      ),
    ).rejects.toBeTruthy();
    expect(
      (
        await upgrade.query(
          'select role from directapply_auth."user" where id=$1',
          [id],
        )
      ).rows[0].role,
    ).toBe("user");
    await expect(
      execute(
        process.execPath,
        [...args, "--confirm-email", "wrong@example.test"],
        { env },
      ),
    ).rejects.toBeTruthy();
    await upgrade.query(
      'update directapply_auth."user" set "emailVerified"=false where id=$1',
      [id],
    );
    await expect(
      execute(process.execPath, [...args, "--confirm-email", email], { env }),
    ).rejects.toBeTruthy();
    await upgrade.query(
      'update directapply_auth."user" set "emailVerified"=true where id=$1',
      [id],
    );
    await execute(process.execPath, [...args, "--confirm-email", email], {
      env,
    });
    expect(
      (
        await upgrade.query(
          'select role from directapply_auth."user" where id=$1',
          [id],
        )
      ).rows[0].role,
    ).toBe("admin");
    expect(
      (
        await upgrade.query(
          "select count(*)::int as n from directapply_auth.session",
        )
      ).rows[0].n,
    ).toBe(0);
    expect(
      (
        await upgrade.query(
          "select event,old_role,new_role from directapply_auth.security_audit_log",
        )
      ).rows,
    ).toEqual([{ event: "role.changed", old_role: "user", new_role: "admin" }]);
  } finally {
    await upgrade.end();
  }
});

test("authentication mutations require trusted origins and password attempts are rate limited", async ({
  request,
}) => {
  expect(
    (
      await request.post("/api/auth/sign-in/email", {
        data: { email: "unknown@example.test", password: randomUUID() },
      })
    ).status(),
  ).toBe(403);
  const statuses: number[] = [];
  for (let i = 0; i < 6; i++) {
    const response = await request.post("/api/auth/sign-in/email", {
      headers: { origin },
      data: { email: `${randomUUID()}@example.test`, password: randomUUID() },
    });
    statuses.push(response.status());
    if (response.status() === 429)
      expect(Number(response.headers()["retry-after"])).toBeGreaterThan(0);
  }
  expect(statuses).toContain(429);
});

test("admin public sign-in and existing sessions open dashboard instead of profile", async ({
  page,
  context,
}) => {
  const credentials = await register(context, "admin");
  await page.goto("/auth/sign-in");
  await page.getByLabel("Email address").fill(credentials.email);
  await page.getByLabel("Password", { exact: true }).fill(credentials.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  for (const route of ["/auth/sign-in", "/auth/sign-up", "/account"]) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/admin\/dashboard$/);
  }
});
