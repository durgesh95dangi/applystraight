import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { testDatabasePort, testMailOrigin } from "./qa-env";

/** Shared helpers for the email-code sign-up flow (no passwords). */

export const makeEmail = () => `${randomUUID()}@example.test`;

export function testDb() {
  return new Pool({
    host: "127.0.0.1",
    port: testDatabasePort,
    user: "postgres",
    database: "postgres",
    password: process.env.DIRECTAPPLY_TEST_DB_PASSWORD,
  });
}

/** Clears every send and request limit so tests don't trip each other. */
export async function clearLimits(db: Pool) {
  await db.query('delete from directapply_auth."rateLimit"');
}

/** Lets the next code be sent now instead of after the 60-second wait. */
export async function skipResendWait(db: Pool, email: string) {
  await db.query(
    `update directapply_auth."rateLimit" set "lastRequest" = "lastRequest" - 61000
     where key = $1`,
    [`email-code:last:${email.toLowerCase()}`],
  );
  // Better Auth's own per-IP limiter on the send route (5 a minute).
  await db.query(
    `delete from directapply_auth."rateLimit" where key not like 'email-code:%'`,
  );
}

/** All codes the local inbox holds for an email, newest first. */
export async function inboxCodes(
  request: APIRequestContext,
  email: string,
): Promise<string[]> {
  const html = await (await request.get(testMailOrigin + "/")).text();
  const codes: string[] = [];
  for (const article of html.split("<article>").slice(1)) {
    if (!article.includes(`<p>${email}</p>`)) continue;
    const match = /data-code>(\d{6})</.exec(article);
    if (match) codes.push(match[1]);
  }
  return codes;
}

/** Waits until the inbox holds `count` codes for the email; returns the newest. */
export async function waitForCode(
  request: APIRequestContext,
  email: string,
  count = 1,
): Promise<string> {
  let codes: string[] = [];
  await expect(async () => {
    codes = await inboxCodes(request, email);
    expect(codes.length).toBeGreaterThanOrEqual(count);
  }).toPass({ timeout: 20000 });
  return codes[0];
}

export function codeBox(page: Page, index = 1) {
  return page.getByRole("textbox", { name: `Digit ${index} of 6` });
}

/** Types a full code into the first box, as a paste or autofill would. */
export async function enterCode(page: Page, code: string) {
  const first = codeBox(page);
  await expect(first).toBeEnabled();
  await first.fill(code);
}

/**
 * First onboarding of an email-code account: the required password step.
 * Sets one and returns it.
 */
export async function setOnboardingPassword(
  page: Page,
  password = `pw-${Date.now()}-${Math.random().toString(36).slice(2)}`,
) {
  await expect(page).toHaveURL(/\/onboarding\/password/, { timeout: 20000 });
  await page.getByLabel("New password").fill(password);
  await page.getByRole("textbox", { name: "Confirm password" }).fill(password);
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page).not.toHaveURL(/\/onboarding\/password/, {
    timeout: 20000,
  });
  return password;
}

/**
 * From the email screen to a signed-in account; returns the code used.
 * /signup asks the onboarding questions first, so by default this uses
 * /login, which also creates an account for a new email; that account then
 * answers the questions after sign-in.
 */
export async function signUpWithCode(
  page: Page,
  email: string,
  path = "/login",
): Promise<string> {
  await page.goto(path);
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page).toHaveURL(/\/verify/);
  await expect(
    page.getByRole("heading", { name: "Check your email" }),
  ).toBeVisible();
  const code = await waitForCode(page.request, email);
  await enterCode(page, code);
  await expect(page).not.toHaveURL(/\/verify/, { timeout: 20000 });
  return code;
}

/** Name, role (first popular chip or a search) and preferences. */
export async function completeOnboarding(
  page: Page,
  options: {
    name: string;
    roleSearch?: string;
    workMode?: "Remote" | "Hybrid" | "Office";
    skipPreferences?: boolean;
    /** Signed-out visitor: the questions end on the email screen. */
    signedOut?: boolean;
  },
) {
  await expect(page).toHaveURL(/\/onboarding\/name/);
  await page.getByLabel("Name").fill(options.name);
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page).toHaveURL(/\/onboarding\/role/);
  if (options.roleSearch) {
    await page.getByLabel("Search roles").fill(options.roleSearch);
    const group = page.getByRole("group", { name: "Matching roles" });
    await group.getByRole("button").first().click();
  } else {
    const group = page.getByRole("group", { name: "Popular roles" });
    await group.getByRole("button").first().click();
  }
  await page.getByRole("button", { name: "Continue" }).click();
  // Signed in with a code: the password comes before the last step.
  if (!options.signedOut) await setOnboardingPassword(page);

  await expect(page).toHaveURL(/\/onboarding\/preferences/);
  if (options.skipPreferences) {
    await page.getByRole("button", { name: "Skip for now" }).click();
  } else {
    if (options.workMode)
      await page
        .getByRole("group", { name: "Remote or office" })
        .getByRole("button", { name: options.workMode })
        .click();
    await page.getByRole("button", { name: "Show my jobs" }).click();
  }
  if (options.signedOut) await expect(page).toHaveURL(/\/signup/);
  else await expect(page).toHaveURL(/\/explore/, { timeout: 20000 });
}

export async function noHorizontalOverflow(page: Page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth + 1,
  );
}
