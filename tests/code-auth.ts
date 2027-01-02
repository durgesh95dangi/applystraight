import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { testDatabasePort, testMailOrigin } from "./qa-env";

/** Shared helpers for the email-code sign-up flow (no passwords). */

/**
 * A short word of letters, for job titles: a mix of letters and digits reads as
 * a company's own job number, which is taken off a title.
 */
export const makeTag = (length = 8) =>
  randomUUID()
    .slice(0, length)
    .replace(/\d/g, (digit) => "ghijklmnop"[Number(digit)]);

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

/** Moves a date on a job, past the admin-only write guard. */
async function moveJobDate(
  db: Pool,
  column: "first_seen_at" | "closed_at",
  jobId: string,
  days: number,
) {
  const client = await db.connect();
  try {
    await client.query("begin");
    await client.query("set local session_replication_role = replica");
    await client.query(
      `update public.jobs
          set ${column} = now() - make_interval(days => $2)
        where id = $1`,
      [jobId, days],
    );
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export const setFoundDaysAgo = (db: Pool, jobId: string, days: number) =>
  moveJobDate(db, "first_seen_at", jobId, days);

export const setClosedDaysAgo = (db: Pool, jobId: string, days: number) =>
  moveJobDate(db, "closed_at", jobId, days);

/** Clears every send and request limit so tests don't trip each other. */
/**
 * Ends the account's free trial (14 days from sign-up, the number a test
 * database starts with) by moving the sign-up back 20 days.
 */
export const endTrial = (db: Pool, email: string) =>
  setSignedUpAt(db, email, new Date(Date.now() - 20 * 86_400_000));

export async function setSignedUpAt(db: Pool, email: string, at: Date) {
  const { rowCount } = await db.query(
    `update directapply_auth."user" set "createdAt" = $1 where email = $2`,
    [at, email],
  );
  if (rowCount !== 1) throw new Error("No account for this email.");
}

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
 * After the code a new account is offered a password; it can skip that
 * (Durga, 2 Jan 2027).
 */
export async function skipPasswordOffer(page: Page) {
  await expect(page).not.toHaveURL(/\/verify/, { timeout: 20000 });
  if (!page.url().includes("/set-password")) return;
  await page
    .getByRole("link", { name: /^Skip for now/ })
    .or(page.getByRole("button", { name: /^Skip for now/ }))
    .click();
  await expect(page).not.toHaveURL(/\/set-password/);
}

/** The name and email on /signup, then the code. */
export async function askForCode(
  page: Page,
  email: string,
  name = "Test Person",
) {
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
}

/**
 * Email-code accounts need no password. Skips the offer, then sets a password through
 * the API, the way the later optional prompt does, and returns it so tests
 * can still sign in with one.
 */
export async function setOnboardingPassword(
  page: Page,
  password = `pw-${Date.now()}-${Math.random().toString(36).slice(2)}`,
) {
  await skipPasswordOffer(page);
  const response = await page.request.post("/api/customer/password", {
    data: { password },
    headers: { origin: new URL(page.url()).origin },
  });
  expect(response.status()).toBe(200);
  return password;
}

/** Sends the sign-up code from the page, as the /signup screen would. */
export async function sendSignUpCode(page: Page, email: string) {
  const status = await page.evaluate(async (address) => {
    // The same visitor id the app sends, so funnel events line up.
    let aid = localStorage.getItem("applystraight.aid");
    if (!aid) {
      aid = crypto.randomUUID();
      localStorage.setItem("applystraight.aid", aid);
    }
    const response = await fetch("/api/auth/email-otp/send-verification-otp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-applystraight-aid": aid,
      },
      credentials: "same-origin",
      body: JSON.stringify({ email: address, type: "sign-in" }),
    });
    sessionStorage.setItem(
      "applystraight.pending-code",
      JSON.stringify({ email: address, sentAt: Date.now(), next: null }),
    );
    return response.status;
  }, email);
  expect(status).toBe(200);
}

/**
 * From the email screen to a signed-in account; returns the code used.
 * /signup asks the onboarding questions first, so by default this sends
 * the code directly and opens /verify; the new account then answers the
 * questions after sign-in. Pass "/signup" to use that screen (after the
 * questions were answered signed out).
 */
export async function signUpWithCode(
  page: Page,
  email: string,
  path?: "/signup",
): Promise<string> {
  if (path) {
    await page.goto(path);
    await askForCode(page, email);
  } else {
    await page.goto("/pricing");
    await sendSignUpCode(page, email);
    await page.goto("/verify");
  }
  await expect(page).toHaveURL(/\/verify/);
  await expect(
    page.getByRole("heading", { name: "Check your email" }),
  ).toBeVisible();
  const code = await waitForCode(page.request, email);
  await enterCode(page, code);
  await skipPasswordOffer(page);
  return code;
}

/**
 * Role (first popular chip or a search), then work style, then location for
 * Office and Hybrid (first popular place). Signed-in people end on /welcome
 * and continue to /explore with "Not now". The name screen is no longer part
 * of onboarding; `name` is kept so older callers still compile.
 */
export async function completeOnboarding(
  page: Page,
  options: {
    name?: string;
    roleSearch?: string;
    workMode?: "Remote" | "Hybrid" | "Office";
    /** No skip any more: picks Remote, which asks nothing further. */
    skipPreferences?: boolean;
    /** Signed-out visitor: the questions end on the email screen. */
    signedOut?: boolean;
  },
) {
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
  await expect(page).toHaveURL(/\/onboarding\/preferences/);
  // No password step in onboarding; one is set through the API for tests
  // that sign in with a password later.
  const password = options.signedOut
    ? undefined
    : await setOnboardingPassword(page);
  await chooseWorkStyle(
    page,
    options.skipPreferences ? "Remote" : (options.workMode ?? "Remote"),
  );
  if (options.signedOut) {
    await expect(page).toHaveURL(/\/signup/);
    return password;
  }
  await expect(page).toHaveURL(/\/welcome/, { timeout: 20000 });
  await leaveWelcome(page);
  return password;
}

/**
 * Remote, Hybrid or Office, the country the browser is in, then "5+ years"
 * (the jobs the tests publish are senior ones), then on from the matches.
 */
export async function chooseWorkStyle(
  page: Page,
  mode: "Remote" | "Hybrid" | "Office",
) {
  await page.getByRole("checkbox", { name: new RegExp(`^${mode}`) }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await choosePlace(page);
  await page.getByRole("radio", { name: /^5\+ years/ }).click();
  await expect(page).toHaveURL(/\/onboarding\/matches/, { timeout: 20000 });
  await page
    .getByRole("link", { name: MATCHES_BUTTON })
    .click({ timeout: 20000 });
}

/** The matches screen's main button: visitors, then signed-in people. */
export const MATCHES_BUTTON =
  /^(See (this job|all [\d,]+ jobs)|Create my free account|Continue)$/;

/** India, without a city, then on to the experience question. */
export async function choosePlace(page: Page) {
  await expect(
    page.getByRole("heading", { name: "Where do you live?" }),
  ).toBeVisible();
  const country = page.getByLabel("Country");
  if (!/India/.test(await country.innerText())) {
    await country.click();
    await page.getByRole("option", { name: "India", exact: true }).click();
  }
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page.getByRole("heading", { name: "How much experience do you have?" }),
  ).toBeVisible();
}

/** From /welcome (jobs this week and Premium) to the job list. */
export async function leaveWelcome(page: Page) {
  await page
    .getByRole("link", { name: /Not now, show me my jobs|See all my jobs/ })
    .click();
  await expect(page).toHaveURL(/\/explore/, { timeout: 20000 });
}

/** Signs in at /login (email + password), the standard customer sign-in. */
export async function signInWithPassword(
  page: Page,
  email: string,
  password: string,
  path = "/login",
) {
  await page.goto(path);
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
  // The form can re-render once the session check ends; fill until it sticks.
  await expect(async () => {
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await expect(page.getByLabel("Email address")).toHaveValue(email);
  }).toPass({ timeout: 10000 });
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 20000 });
}

export async function noHorizontalOverflow(page: Page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth + 1,
  );
}
