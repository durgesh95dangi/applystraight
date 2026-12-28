import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { Pool } from "pg";
import { testDatabasePort, testMailOrigin, testOrigin } from "./qa-env";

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

test("an administrator resets a forgotten password at /forgot", async ({
  page,
  context,
}, testInfo) => {
  await db.query('delete from directapply_auth."rateLimit"');
  const email = `${randomUUID()}@example.test`;
  const old = randomUUID() + "Aa1!";
  const fresh = randomUUID() + "Bb2!";
  const { user } = await (
    await context.request.post("/api/auth/sign-up/email", {
      headers: { origin: testOrigin },
      data: { email, password: old, name: "Forgot Test" },
    })
  ).json();
  await db.query(
    `update directapply_auth."user" set role='admin',"emailVerified"=true where id=$1`,
    [user.id],
  );

  await page.goto("/admin/login");
  await expect(
    page.getByRole("button", { name: "Sign in to admin" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /forgot/i })).toHaveCount(0);

  const response = await page.goto("/forgot");
  expect(response!.status()).toBe(200);
  expect(response!.headers()["x-robots-tag"]).toBe("noindex");
  await expect(
    page.getByRole("link", { name: "Back to sign in" }),
  ).toHaveAttribute("href", "/admin/login");
  await page.screenshot({ path: testInfo.outputPath("forgot.png") });
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("status")).toContainText("reset link");

  await page.goto(testMailOrigin);
  const link = await page
    .locator("article")
    .filter({ hasText: email })
    .filter({ hasText: "Reset your ApplyStraight password" })
    .getByRole("link")
    .getAttribute("href");
  expect(link).toContain(testOrigin + "/forgot#token=");
  await page.goto(link!);
  await page.getByLabel("New password", { exact: true }).fill(fresh);
  await page.getByLabel("Confirm password", { exact: true }).fill(fresh);
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page).toHaveURL(/\/admin\/login\?updated=1$/);
  await expect(page.getByRole("status")).toContainText("password was updated");

  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(old);
  await page.getByRole("button", { name: "Sign in to admin" }).click();
  await expect(page.getByRole("alert")).toContainText("incorrect");
  await page.getByLabel("Password", { exact: true }).fill(fresh);
  await page.getByRole("button", { name: "Sign in to admin" }).click();
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
});
