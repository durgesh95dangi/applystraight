import { randomUUID } from "node:crypto";
import { test, expect, type BrowserContext } from "@playwright/test";
import { Pool } from "pg";
import { testDatabasePort, testOrigin } from "./qa-env";

const db = new Pool({
  host: "127.0.0.1",
  port: testDatabasePort,
  user: "postgres",
  database: "postgres",
  password: process.env.DIRECTAPPLY_TEST_DB_PASSWORD,
});
test.afterAll(async () => {
  await db.end();
});

async function signIn(context: BrowserContext, role: "admin" | "user") {
  await db.query('delete from directapply_auth."rateLimit"');
  const email = `${randomUUID()}@example.test`;
  const password = randomUUID() + "Aa1!";
  const post = (path: string, data: object) =>
    context.request.post(path, { headers: { origin: testOrigin }, data });
  const { user } = await (
    await post("/api/auth/sign-up/email", {
      email,
      password,
      name: "Home Test",
    })
  ).json();
  await db.query(
    `update directapply_auth."user" set role=$2,"emailVerified"=true where id=$1`,
    [user.id, role],
  );
  expect(
    (await post("/api/auth/sign-in/email", { email, password })).ok(),
  ).toBe(true);
}

const status = async (context: BrowserContext, path: string) => {
  const response = await context.request.get(path, {
    maxRedirects: 0,
    headers: { accept: "text/html" },
  });
  return [response.status(), response.headers()["location"] ?? ""];
};

test("a signed-in administrator only gets the admin site", async ({
  page,
  context,
}) => {
  await signIn(context, "admin");
  for (const path of [
    "/",
    "/explore",
    "/explore?q=designer",
    "/companies",
    "/jobs/any-job",
    "/pricing",
    "/privacy",
    "/home",
    "/profile",
    "/onboarding",
    "/login",
    "/signup",
    "/account",
  ])
    expect(await status(context, path), path).toEqual([
      302,
      "/admin/dashboard",
    ]);
  for (const path of ["/forgot", "/account/change-password"])
    expect((await status(context, path))[0], path).toBe(200);

  await page.goto("/");
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  await expect(page.locator(".customer-shell")).toHaveCount(0);

  // A link followed inside the app never reaches the server.
  await page.goto("/forgot");
  await page.evaluate(() => {
    history.pushState(null, "", "/explore");
    dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
});

test("customers and guests keep the customer site", async ({ context }) => {
  expect((await status(context, "/"))[0]).toBe(200);
  expect((await status(context, "/explore"))[0]).toBe(200);
  await signIn(context, "user");
  expect(await status(context, "/")).toEqual([302, "/explore"]);
  expect((await status(context, "/explore"))[0]).toBe(200);
  expect((await status(context, "/pricing"))[0]).toBe(200);
  expect((await status(context, "/admin/dashboard"))[0]).toBe(403);
});
