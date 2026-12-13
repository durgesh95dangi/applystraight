import { testOrigin, testMailOrigin } from "./qa-env";
import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

const mailUrl = testMailOrigin + "/";
const password = () => randomUUID() + "aA1!";
const address = () => randomUUID() + "@example.test";

async function openMail(page: Page, email: string, subject: string) {
  await page.goto(mailUrl);
  const message = page
    .locator("article")
    .filter({ hasText: email })
    .filter({ hasText: subject })
    .first();
  await message.getByRole("link").click();
}

async function submitEmail(page: Page, route: string, email: string) {
  await page.goto(route);
  await page.getByLabel("Email address").fill(email);
  await page.locator('button[type="submit"]').click();
}

async function signIn(page: Page, email: string, pass: string) {
  await page.goto("/auth/sign-in");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(pass);
  const settled = async () =>
    expect
      .poll(
        async () =>
          (await page.getByRole("alert").count()) > 0 ||
          !page.url().includes("/auth/sign-in"),
      )
      .toBe(true);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  // Consecutive password checks deliberately exercise the same real IP limiter.
  await settled();
  if (
    (await page.getByRole("alert").allTextContents()).some((text) =>
      text.includes("Too many requests"),
    )
  ) {
    await page.waitForTimeout(11000);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await settled();
  }
  // A signed-in person who hasn't finished onboarding is sent to it; the
  // account page this test checks is still reachable directly.
  if (!page.url().includes("/auth/sign-in")) {
    await page.goto("/account");
    await expect(
      page.getByRole("heading", { name: "Your account" }),
    ).toBeVisible();
  }
}

async function newPassword(page: Page, value: string) {
  await page.getByLabel("New password", { exact: true }).fill(value);
  await page.getByLabel("Confirm password", { exact: true }).fill(value);
  await page.getByRole("button", { name: "Update password" }).click();
}

test("verified registration, profile persistence, session, sign-out, password change and recovery", async ({
  page,
  browser,
}) => {
  const email = address(),
    initial = password(),
    changed = password(),
    recovered = password();
  await page.goto("/account");
  await expect(page).toHaveURL(/auth\/sign-in/);
  expect((await page.request.get("/api/profile")).status()).toBe(401);

  // Customers sign up with an email code (tests/onboarding.spec.ts). The
  // /auth/* password pages remain for the operator and admin setup, and are
  // what this test covers.
  await page.goto("/auth/sign-up");
  await page.getByLabel("Name", { exact: true }).fill("Test User");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(initial);
  await page.getByLabel("Confirm password", { exact: true }).fill(initial);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("status")).toContainText("verification link");
  await signIn(page, email, initial);
  await expect(page.getByRole("alert")).toContainText("verify your email");
  await submitEmail(page, "/auth/resend", email);
  await expect(page.getByRole("status")).toContainText("new verification link");
  await page.goto(mailUrl);
  await expect(
    page
      .locator("article")
      .filter({ hasText: email })
      .filter({ hasText: "Verify your ApplyStraight email" }),
  ).toHaveCount(2);
  await openMail(page, email, "Verify your ApplyStraight email");
  await expect(page).toHaveURL(/auth\/callback$/);
  await page.getByRole("button", { name: "Verify email and continue" }).click();
  await expect(page.getByRole("status")).toContainText("Email verified");

  await signIn(page, email, initial);
  await expect(
    page.getByRole("heading", { name: "Your account" }),
  ).toBeVisible();
  const user = (await (await page.request.get("/api/auth/get-session")).json())
    .user;
  const profile = await (await page.request.get("/api/profile")).json();
  expect(profile.id).toBe(user.id);
  expect(profile.created_at).toBeTruthy();
  expect(
    (await page.context().cookies()).some(
      (c) => c.name.includes("session_token") && c.httpOnly,
    ),
  ).toBe(true);
  await page.reload();
  await expect(page.getByText(email, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/auth\/sign-in/);
  expect((await page.request.get("/api/profile")).status()).toBe(401);
  await signIn(page, email, initial);
  await page.getByRole("link", { name: "Change password" }).click();
  await page.getByLabel("Current password").fill(password());
  await newPassword(page, changed);
  await expect(page.getByRole("alert")).toContainText(
    "current password is incorrect",
  );
  await page.getByLabel("Current password").fill(initial);
  await newPassword(page, changed);
  await expect(page.getByRole("status")).toContainText("password was updated");
  await signIn(page, email, initial);
  await expect(page.getByRole("alert")).toContainText(
    "email or password is incorrect",
  );
  await signIn(page, email, changed);
  await expect(page.getByText(email)).toBeVisible();

  const fresh = await browser.newContext({ baseURL: testOrigin });
  try {
    const recoveryPage = await fresh.newPage();
    await submitEmail(recoveryPage, "/auth/forgot-password", email);
    await expect(recoveryPage.getByRole("status")).toContainText("reset link");
    await recoveryPage.goto(mailUrl);
    const link = await recoveryPage
      .locator("article")
      .filter({ hasText: email })
      .filter({ hasText: "Reset your ApplyStraight password" })
      .getByRole("link")
      .getAttribute("href");
    await recoveryPage.goto(link!);
    await expect(recoveryPage).toHaveURL(/auth\/reset-password$/);
    await newPassword(recoveryPage, recovered);
    await expect(recoveryPage.getByRole("status")).toContainText(
      "password was updated",
    );
    expect((await page.request.get("/api/profile")).status()).toBe(401);
    await recoveryPage.goto(link!);
    await newPassword(recoveryPage, password());
    await expect(recoveryPage.getByRole("alert")).toContainText("expired");
    await signIn(recoveryPage, email, recovered);
    await expect(recoveryPage.getByText(email)).toBeVisible();
  } finally {
    await fresh.close();
  }
});

test("incomplete links, password mismatch and cross-origin signup are rejected", async ({
  page,
}) => {
  await page.goto("/auth/callback");
  await expect(page.getByRole("alert")).toContainText(
    "valid verification link",
  );
  await page.goto("/auth/reset-password");
  await expect(page.getByRole("alert")).toContainText("password reset email");
  await page.goto("/auth/sign-up");
  await page.getByLabel("Name", { exact: true }).fill("Test User");
  await page.getByLabel("Email address").fill(address());
  await page.getByLabel("Password", { exact: true }).fill(password());
  await page.getByLabel("Confirm password", { exact: true }).fill(password());
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("alert")).toContainText("do not match");
  const denied = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: "https://untrusted.example" },
    data: { email: address(), name: "Test User", password: password() },
  });
  expect(denied.status()).toBe(403);
});

test("two verified users can only read their own profile", async ({
  browser,
}) => {
  const origin = testOrigin;
  const first = await browser.newContext({ baseURL: origin });
  const second = await browser.newContext({ baseURL: origin });
  try {
    const profiles: string[] = [];
    for (const context of [first, second]) {
      const email = address(),
        pass = password();
      const signup = await context.request.post("/api/auth/sign-up/email", {
        data: { email, name: "Another user", password: pass },
        headers: { origin },
      });
      expect(signup.status()).toBe(200);
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      page.setDefaultNavigationTimeout(30000);
      await openMail(page, email, "Verify your ApplyStraight email");
      await page
        .getByRole("button", { name: "Verify email and continue" })
        .click();
      await expect(page.getByRole("status")).toContainText("Email verified");
      await signIn(page, email, pass);
      await expect(page.getByText(email, { exact: true })).toBeVisible();
      const response = await context.request.get("/api/profile");
      expect(response.status()).toBe(200);
      profiles.push((await response.json()).id);
    }
    expect(profiles[0]).not.toBe(profiles[1]);
    const response = await first.request.get("/api/profile?id=" + profiles[1]);
    expect((await response.json()).id).toBe(profiles[0]);
  } finally {
    // Keep a failing assertion or timeout visible if Playwright already closed
    // either context during teardown.
    await Promise.allSettled([first.close(), second.close()]);
  }
});
