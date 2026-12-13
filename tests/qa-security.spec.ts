import { testOrigin, testDatabasePort } from "./qa-env";
import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { createApi } from "../server/auth";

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

test("duplicate registrations preserve one identity and invalid admin credentials remain denied", async ({
  context,
  page,
}) => {
  const email = `${randomUUID()}@example.test`,
    password = randomUUID() + "Aa1!";
  const name = "'); delete from public.profiles; --";
  const signup = await context.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: { email, password, name },
  });
  expect(signup.status()).toBe(200);
  const { user } = await signup.json();
  const duplicate = await context.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: { email, password: randomUUID(), name: "Duplicate attempt" },
  });
  // Better Auth can intentionally return a generic success to prevent account
  // enumeration. The authoritative invariant is a single unchanged identity.
  expect([200, 400, 422]).toContain(duplicate.status());
  expect(
    (
      await db.query(
        'select id,name,role from directapply_auth."user" where email=$1',
        [email],
      )
    ).rows,
  ).toEqual([{ id: user.id, name, role: "user" }]);
  expect(
    (await db.query("select id from public.profiles where id=$1", [user.id]))
      .rows,
  ).toEqual([{ id: user.id }]);
  expect(
    (
      await db.query(
        'select count(*)::int as n from directapply_auth.account where "userId"=$1',
        [user.id],
      )
    ).rows[0].n,
  ).toBe(1);
  await db.query(
    'update directapply_auth."user" set "emailVerified"=true where id=$1',
    [user.id],
  );
  await page.goto("/admin/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(randomUUID());
  await page.getByRole("button", { name: "Sign in to admin" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "email or password is incorrect",
  );
  await expect(page.locator(".adm-shell")).toHaveCount(0);
  expect((await context.request.get("/api/admin/session")).status()).toBe(401);
  const injection = await context.request.post("/api/auth/sign-in/email", {
    headers: { origin },
    data: { email: "' OR 1=1 --", password },
  });
  expect(injection.status()).toBe(400);
});

test("database failures are generic and API pools release connections after requests", async () => {
  const unavailable = new Pool({
    host: "127.0.0.1",
    port: 1,
    user: "qa_offline",
    password: "synthetic-not-a-real-credential",
    connectionTimeoutMillis: 200,
  });
  try {
    const offlineApi = createApi(
      unavailable,
      origin,
      "qa-only-secret-" + randomUUID(),
      async () => {},
    );
    const response = await offlineApi(
      new Request(origin + "/api/auth/sign-up/email", {
        method: "POST",
        headers: {
          origin,
          "Content-Type": "application/json",
          "cf-connecting-ip": "192.0.2.61",
        },
        body: JSON.stringify({
          email: `${randomUUID()}@example.test`,
          password: randomUUID(),
          name: "Offline database test",
        }),
      }),
    );
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: "Service temporarily unavailable",
    });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  } finally {
    await unavailable.end();
  }

  const pool = new Pool({
    ...config,
    options: "-c role=directapply_server",
    max: 2,
  });
  try {
    const api = createApi(
      pool,
      origin,
      "qa-only-secret-" + randomUUID(),
      async () => {},
    );
    for (let count = 0; count < 5; count++) {
      const response = await api(new Request(origin + "/api/admin/session"));
      expect(response.status).toBe(401);
    }
    expect(pool.totalCount).toBeLessThanOrEqual(2);
    expect(pool.idleCount).toBe(pool.totalCount);
    expect(pool.waitingCount).toBe(0);
  } finally {
    await pool.end();
  }
  expect(pool.totalCount).toBe(0);
});
