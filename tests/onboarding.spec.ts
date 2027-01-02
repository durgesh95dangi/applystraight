import {
  FREE_TRIAL_ON,
  TRIAL_DAYS_SLOT,
  TRIAL_TITLE,
} from "../src/shared/paywall";
import { testMailOrigin, testOrigin } from "./qa-env";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import {
  askForCode,
  choosePlace,
  chooseWorkStyle,
  clearLimits,
  codeBox,
  completeOnboarding,
  enterCode,
  inboxCodes,
  leaveWelcome,
  makeEmail,
  makeTag,
  noHorizontalOverflow,
  signUpWithCode,
  setOnboardingPassword,
  sendSignUpCode,
  MATCHES_BUTTON,
  signInWithPassword,
  skipPasswordOffer,
  skipResendWait,
  testDb,
  waitForCode,
} from "./code-auth";

/**
 * New-user onboarding: Name, Role, Preferences asked first, then email code
 * sign-up, then first results with the answers saved to the account. Also
 * the routing guards, the code send limits, expired and locked codes, phone
 * width and the funnel events.
 */

const origin = testOrigin;
const db = testDb();

/** The sign-up screen says the launch offer while the paywall is hidden. */
const SIGN_UP_TITLE = FREE_TRIAL_ON
  ? TRIAL_TITLE.replace(TRIAL_DAYS_SLOT, "14")
  : "Sign up to see your jobs";

test.beforeEach(async () => {
  await clearLimits(db);
});

test.afterAll(async () => {
  await db.end();
});

async function anonymousIdOf(page: Page) {
  return page.evaluate(() => localStorage.getItem("applystraight.aid"));
}

type EventRow = {
  event_name: string;
  user_id: string | null;
  properties: Record<string, unknown>;
};

async function eventsFor(anonymousId: string): Promise<EventRow[]> {
  const { rows } = await db.query<EventRow>(
    `select event_name, user_id, properties from public.onboarding_events
     where anonymous_id = $1 order by created_at, id`,
    [anonymousId],
  );
  return rows;
}

async function adminContext(context: BrowserContext) {
  const email = `admin-${randomUUID()}@example.test`;
  const password = `${randomUUID()}Aa1!`;
  const signup = await context.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: { name: "Onboarding Admin", email, password },
  });
  expect(signup.status()).toBe(200);
  const { user } = await signup.json();
  await db.query(
    'update directapply_auth."user" set role=$1,"emailVerified"=true where id=$2',
    ["admin", user.id],
  );
  const signin = await context.request.post("/api/auth/sign-in/email", {
    headers: { origin },
    data: { email, password },
  });
  expect(signin.status()).toBe(200);
}

/** Publishes one remote senior Product Designer job so results aren't empty. */
async function publishDesignJob(browser: import("@playwright/test").Browser) {
  return publishJob(browser, {
    role: "Product Designer",
    title: "Senior Product Designer",
    location_raw: "Remote",
    workplace_type: "remote",
  });
}

async function publishJob(
  browser: import("@playwright/test").Browser,
  spec: {
    role: string;
    title: string;
    location_raw: string;
    workplace_type: "remote" | "onsite";
  },
) {
  const context = await browser.newContext({ baseURL: origin });
  try {
    await adminContext(context);
    const unique = makeTag();
    const company = await context.request.post("/api/admin/companies", {
      headers: { origin },
      data: {
        name: `Onboarding Co ${unique}`,
        website_url: `https://onb-${unique}.example.test`,
        careers_url: `https://onb-${unique}.example.test/careers`,
        headquarters_country: "United States",
        status: "active",
      },
    });
    expect(company.status(), await company.text()).toBe(201);
    const { rows } = await db.query<{ id: string }>(
      `select id from public.job_roles where name = $1 limit 1`,
      [spec.role],
    );
    const created = await context.request.post("/api/admin/jobs", {
      headers: { origin },
      data: {
        company_id: (await company.json()).id,
        input: {
          title: `${spec.title} ${unique}`,
          description_html: "<p>Calm, useful work for real customers.</p>",
          location_raw: spec.location_raw,
          apply_url: `https://careers.example.test/jobs/${randomUUID()}`,
          source_published_at: new Date().toISOString(),
        },
        selections: {
          workplace_type: spec.workplace_type,
          remote_eligibility:
            spec.workplace_type === "remote" ? "worldwide" : "unknown",
          remote_eligible_countries: [],
          remote_eligible_regions: [],
          employment_type: "full_time",
          seniority_level: "senior",
          ...(rows[0] ? { normalized_role_id: rows[0].id } : {}),
        },
        visibility_status: "draft",
      },
    });
    expect(created.status(), await created.text()).toBe(201);
    const job = (await created.json()).job;
    const published = await context.request.post(
      `/api/admin/jobs/${job.id}/actions`,
      {
        headers: { origin },
        data: {
          action: "publish",
          expected_version: job.version,
          reason: "Onboarding E2E results",
        },
      },
    );
    expect(published.status(), await published.text()).toBe(200);
    return `${spec.title} ${unique}`;
  } finally {
    await context.close();
  }
}

test("questions first, then email code sign-up, then first results, with every funnel event once", async ({
  page,
  browser,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const jobTitle = await publishDesignJob(browser);
  const email = makeEmail();

  // Create account starts with the questions, not the email.
  await page.goto("/signup");
  // The role is the first question (no name screen).
  await expect(page).toHaveURL(/\/onboarding\/role$/);
  await expect(page.getByRole("progressbar")).toHaveText("0%");
  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  // The guard keeps a visitor on the first unanswered question.
  await page.goto("/onboarding/preferences");
  await expect(page).toHaveURL(/\/onboarding\/role/);

  await completeOnboarding(page, {
    roleSearch: "Product Designer",
    workMode: "Remote",
    signedOut: true,
  });
  // Nothing is saved to the server before sign-up.
  const before = await db.query(
    'select count(*)::int as n from directapply_auth."user" where email = $1',
    [email],
  );
  expect(before.rows[0].n).toBe(0);

  // Email last: one wrong code first, then the right one.
  await expect(page).toHaveURL(/\/signup$/);
  await expect(page.getByRole("heading", { name: SIGN_UP_TITLE })).toBeVisible({
    timeout: 20000,
  });
  await expect(page.getByText(/Your answers are saved\./)).toBeVisible();
  await askForCode(page, email, "Asha Rao");
  await expect(page).toHaveURL(/\/verify$/);
  await expect(page.getByText(/Resend code in \d+s/)).toBeVisible();
  const code = await waitForCode(page.request, email);
  const wrong = code === "000000" ? "111111" : "000000";
  await enterCode(page, wrong);
  await expect(page.getByRole("alert")).toContainText(
    "That code didn’t work. 4 tries left.",
  );
  // Focus returns to the first box after a wrong code.
  await expect(codeBox(page, 1)).toBeFocused();
  await enterCode(page, code);
  // A password is required before the results.
  await setOnboardingPassword(page);
  // The answers are saved to the new account; /welcome shows how
  // many jobs there are for the role, the newest and Premium.
  await expect(page).toHaveURL(/\/welcome$/, { timeout: 20000 });
  await expect(
    page.getByRole("heading", {
      name: /^[\d,]+ open Product Designer jobs? fits? you$/,
    }),
  ).toBeVisible({ timeout: 20000 });
  await expect(
    page.getByRole("region", { name: "Best fit for you" }).getByText(jobTitle),
  ).toBeVisible();
  // New accounts see the Premium plans; this one has bought one, so the
  // jobs below are open (as after checkout and Dodo's webhook).
  await db.query(
    `insert into public.customer_subscriptions
       (user_id, mode, provider_subscription_id, product_id, status, current_period_end)
     select id, 'test', 'sub_onboarding_' || id, 'pdt_test_monthly', 'active', now() + interval '7 days'
       from directapply_auth."user" where email = $1`,
    [email],
  );
  await page.reload();
  // "Not now" opens the job list with the answers as its filters; ?welcome=1
  // is dropped once read.
  await leaveWelcome(page);
  await expect(page).toHaveURL(/\/explore(\?(role|q)=|$)/, { timeout: 20000 });
  // One list on home: the jobs for the saved role, no separate "for you".
  await expect(page.getByRole("region", { name: "Jobs for you" })).toHaveCount(
    0,
  );
  const forYou = page.getByRole("region", { name: "Job search results" });
  await expect(forYou.getByText(jobTitle)).toBeVisible({ timeout: 20000 });

  // A finished user can't reopen onboarding.
  await page.goto("/onboarding/role");
  await expect(page).toHaveURL(/\/explore(\?(role|q)=|$)/);
  // With Premium the job is open (checkout is on in tests).
  await forYou
    .getByRole("link", { name: new RegExp(`View job: ${jobTitle}`) })
    .click();

  // Funnel events: each once, in order, with the right properties, joined
  // by the browser's anonymous id and, after sign-in, the account.
  const aid = await anonymousIdOf(page);
  expect(aid).toMatch(/^[A-Za-z0-9-]{8,64}$/);
  const expected = [
    "role_viewed",
    "role_selected",
    "preferences_viewed",
    "preferences_completed",
    "signup_viewed",
    "signup_method_chosen",
    "code_sent",
    "code_failed",
    "code_verified",
    "first_results_viewed",
    "job_apply_clicked",
  ];
  let events: EventRow[] = [];
  await expect(async () => {
    // The role screen opens twice above (once more after the guard sends the
    // visitor back to it), so role_viewed is counted once here.
    events = (await eventsFor(aid!)).filter(
      (e, i, all) =>
        e.event_name !== "role_viewed" ||
        all.findIndex((o) => o.event_name === "role_viewed") === i,
    );
    expect(events.map((e) => e.event_name).sort()).toEqual(
      [...expected].sort(),
    );
  }).toPass({ timeout: 15000 });
  const order = events.map((e) => e.event_name);
  // signup_method_chosen and code_sent are sent at the same moment, so only
  // the steps a person takes one after another are checked for order.
  for (const [before, after] of [
    ["role_viewed", "role_selected"],
    ["role_selected", "preferences_viewed"],
    ["preferences_viewed", "preferences_completed"],
    ["preferences_completed", "signup_viewed"],
    ["signup_viewed", "code_failed"],
    ["code_sent", "code_failed"],
    ["code_failed", "code_verified"],
    ["code_verified", "first_results_viewed"],
    ["first_results_viewed", "job_apply_clicked"],
  ])
    expect(order.indexOf(before), `${before} before ${after}`).toBeLessThan(
      order.indexOf(after),
    );
  const props = (name: string) =>
    events.find((e) => e.event_name === name)!.properties;
  expect(props("signup_viewed")).toEqual({ source: "direct", page: "signup" });
  expect(props("signup_method_chosen")).toEqual({ method: "email" });
  expect(props("code_sent")).toEqual({ is_resend: false });
  expect(props("code_failed")).toEqual({ reason: "invalid_code" });
  expect(props("code_verified")).toMatchObject({ attempts: 2 });
  expect(props("role_selected")).toEqual({
    via: "search",
    role: "Product Designer",
  });
  expect(props("preferences_completed")).toEqual({
    locations_count: 1,
    work_modes: ["remote"],
    experience: "5+",
  });
  expect(props("first_results_viewed")).toMatchObject({
    used_fallback: false,
  });
  expect(
    Number(props("first_results_viewed").result_count),
  ).toBeGreaterThanOrEqual(1);
  expect(props("job_apply_clicked")).toMatchObject({ position_in_list: 1 });
  // Before sign-in there is no account; after it, every event has one.
  const { rows } = await db.query<{ id: string }>(
    'select id from directapply_auth."user" where email = $1',
    [email],
  );
  const userId = rows[0].id;
  // The answers given before sign-up are on the account.
  const saved = await (await page.request.get("/api/customer/profile")).json();
  expect(saved.preferences.roles[0].role_name).toBe("Product Designer");
  expect(saved.preferences.workplace_types).toEqual(["remote"]);
  expect(saved.profile.display_name).toBe("Asha Rao");
  expect(saved.preferences.locations[0].country_code).toBe("IN");
  expect(saved.profile.onboarding_next).toBe("done");
  for (const event of events) {
    const signedIn =
      order.indexOf(event.event_name) >= order.indexOf("code_verified");
    expect(event.user_id, event.event_name).toBe(signedIn ? userId : null);
  }
  // The opened job is a little grey in the list, also after a reload.
  await page.goBack(); // closes the job panel
  await page.reload();
  const opened = forYou.locator('[data-slot="card"][data-opened]');
  await expect(opened).toHaveCount(1, { timeout: 20000 });
  await expect(
    opened.getByRole("link", {
      name: `View job: ${jobTitle}`,
    }),
  ).toHaveAccessibleName(/\(opened before\)$/);
  if (process.env.SHOT_DIR)
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/opened-job-${test.info().project.name}.png`,
    });
  // No email address or code is ever stored in an event.
  expect(JSON.stringify(events)).not.toContain(email);
  expect(JSON.stringify(events)).not.toContain(code);
  // Only the code email was sent.
  const html = await (await page.request.get(`${testMailOrigin}/`)).text();
  const forThisEmail = html
    .split("<article>")
    .slice(1)
    .filter((a) => a.includes(`<p>${email}</p>`));
  expect(forThisEmail).toHaveLength(1);
  expect(forThisEmail[0]).toContain("Your ApplyStraight code");
  expect(errors).toEqual([]);
});

test("a customer stays signed in for a year on this browser; an administrator away for a week does not", async ({
  page,
  browser,
}) => {
  const email = makeEmail();
  await signUpWithCode(page, email);
  const user = async () =>
    (await (await page.request.get("/api/auth/get-session")).json())?.user
      ?.email;
  const sessionDays = async () => {
    const cookie = (await page.context().cookies()).find((c) =>
      c.name.includes("session_token"),
    )!;
    return (cookie.expires - Date.now() / 1000) / 86_400;
  };
  expect(await sessionDays()).toBeGreaterThan(364);
  const lastHere = (address: string, days: number) =>
    db.query(
      `update directapply_auth.session s
          set "updatedAt" = now() - make_interval(days => $2),
              "expiresAt" = now() + make_interval(days => 365 - $2)
         from directapply_auth."user" u
        where u.id = s."userId" and u.email = $1`,
      [address, days],
    );
  // Back after eleven months: still signed in, and the year starts again.
  await lastHere(email, 330);
  expect(await user()).toBe(email);
  const { rows } = await db.query<{ days: number }>(
    `select extract(epoch from s."expiresAt" - now())::float8 / 86400 as days
       from directapply_auth.session s
       join directapply_auth."user" u on u.id = s."userId" where u.email = $1`,
    [email],
  );
  expect(rows[0].days).toBeGreaterThan(364);
  // After more than a year: signed out.
  await lastHere(email, 366);
  expect(await user()).toBeUndefined();

  const admin = await browser.newContext({ baseURL: origin });
  try {
    await adminContext(admin);
    const address = (
      await (await admin.request.get("/api/auth/get-session")).json()
    ).user.email;
    const jobs = async () =>
      (await admin.request.get("/api/admin/jobs")).status();
    await lastHere(address, 6);
    expect(await jobs()).toBe(200);
    await lastHere(address, 8);
    expect(await jobs()).toBe(401);
    // Opening the site does not bring the old session back.
    await admin.request.get("/api/auth/get-session");
    expect(await jobs()).toBe(401);
  } finally {
    await admin.close();
  }
});

test("phones show the filter chips in the Filters sheet, not above the list", async ({
  page,
}, testInfo) => {
  const phone = testInfo.project.name === "mobile";
  await page.goto("/explore?role=frontend-developer&workplace=remote");
  const filters = page.getByRole("button", { name: /^Filters/ });
  const above = page.getByRole("list", { name: "Applied filters" });
  if (!phone) {
    await expect(above.getByRole("button", { name: /^Remove/ })).toHaveCount(2);
    await filters.click();
    await expect(
      page.getByRole("dialog").getByRole("group", { name: "Chosen filters" }),
    ).toHaveCount(0);
    return;
  }
  await expect(filters).toHaveAccessibleName("Filters, 2 applied");
  await expect(above).toBeHidden();
  await filters.click();
  const sheet = page.getByRole("dialog");
  const chosen = sheet.getByRole("group", { name: "Chosen filters" });
  await expect(chosen.getByRole("button", { name: /^Remove/ })).toHaveCount(2);
  // A chip taken off changes the list only after Apply.
  await chosen.getByRole("button", { name: "Remove Remote" }).click();
  await expect(
    sheet.getByRole("checkbox", { name: /^Remote/ }),
  ).not.toBeChecked();
  expect(page.url()).toContain("workplace=remote");
  await sheet.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(page).not.toHaveURL(/workplace=remote/);
  await expect(page).toHaveURL(/role=frontend-developer/);
  await expect(filters).toHaveAccessibleName("Filters, 1 applied");
  await expect(above).toBeHidden();
  // The role can be taken off too.
  await filters.click();
  await chosen.getByRole("button", { name: /^Remove Role/ }).click();
  await sheet.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(page).not.toHaveURL(/role=/);
  await expect(filters).toHaveAccessibleName("Filters");
});

test("logged in: the answers shape the list without chips, only picked filters show", async ({
  page,
}, testInfo) => {
  const phone = testInfo.project.name === "mobile";
  await signUpWithCode(page, makeEmail());
  await page.goto("/onboarding/role");
  await completeOnboarding(page, { roleSearch: "Product Designer" });
  const roles = (
    await (await page.request.get("/api/customer/profile")).json()
  ).preferences.roles.map(
    (role: { normalized_role_id: string }) => role.normalized_role_id,
  );
  expect(roles.length).toBeGreaterThan(0);
  const filters = page.getByRole("button", { name: /^Filters/ });
  const showAll = page.getByRole("button", { name: "Show all jobs" });
  const above = page.getByRole("list", { name: "Applied filters" });
  const hasRoles = () =>
    expect
      .poll(() => new URL(page.url()).searchParams.getAll("role").join())
      .toBe(roles.join());

  // Also from an old "all jobs" address: their own jobs, and no chip.
  await page.goto("/explore?all=1");
  await hasRoles();
  expect(page.url()).not.toContain("all=1");
  await expect(filters).toHaveAccessibleName("Filters");
  await expect(above).toHaveCount(0);
  // An empty list still has a way on.
  await expect(
    page.getByRole("status").getByText(/^[\d,]+ jobs?$/),
  ).toBeVisible();
  if (await page.getByText("0 jobs", { exact: true }).isVisible())
    await expect(
      page.getByRole("link", { name: "Change my answers" }),
    ).toBeVisible();

  // Two picked filters show; the answers still do not.
  await filters.click();
  const panel = page.getByRole("dialog");
  await expect(panel.getByRole("button", { name: "Reset" })).toBeDisabled();
  await panel.getByRole("checkbox", { name: /^Hybrid/ }).click();
  await panel.getByRole("radio", { name: /^This month/ }).click();
  await panel.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(filters).toHaveAccessibleName("Filters, 2 applied");
  await expect(showAll).toHaveCount(0);
  if (phone) {
    await expect(above).toBeHidden();
    await filters.click();
    const chosen = panel.getByRole("group", { name: "Chosen filters" });
    await expect(chosen.getByRole("button", { name: /^Remove/ })).toHaveCount(
      2,
    );
    await expect(showAll).toHaveCount(0);
  } else {
    await expect(above.getByRole("button", { name: /^Remove/ })).toHaveCount(2);
    await above.getByRole("button", { name: "Remove Hybrid" }).click();
    await expect(above.getByRole("button", { name: /^Remove/ })).toHaveCount(1);
    await hasRoles();
    await filters.click();
  }
  // Reset goes back to their own jobs, not to every job.
  await panel.getByRole("button", { name: "Reset" }).click();
  await panel.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(filters).toHaveAccessibleName("Filters");
  await expect(above).toHaveCount(0);
  await hasRoles();
  if (process.env.SHOT_DIR)
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/own-jobs-${testInfo.project.name}.png`,
    });
});

test("the events endpoint stores only known events and properties", async ({
  request,
}) => {
  const aid = randomUUID();
  const post = (data: unknown, headers: Record<string, string> = { origin }) =>
    request.post("/api/events", { headers, data });
  expect(
    (
      await post({ name: "made_up", anonymous_id: aid, properties: {} })
    ).status(),
  ).toBe(400);
  // code_sent comes from the server only.
  expect(
    (
      await post({ name: "code_sent", anonymous_id: aid, properties: {} })
    ).status(),
  ).toBe(400);
  expect(
    (
      await post(
        { name: "role_viewed", anonymous_id: aid },
        { origin: "https://untrusted.example" },
      )
    ).status(),
  ).toBe(403);
  expect(
    (
      await post({
        name: "role_selected",
        anonymous_id: aid,
        properties: {
          via: "free_text",
          role: "  Underwater   welder  ",
          email: "someone@example.test",
        },
      })
    ).status(),
  ).toBe(204);
  const events = await eventsFor(aid);
  expect(events).toEqual([
    {
      event_name: "role_selected",
      user_id: null,
      properties: { via: "free_text", role: "Underwater welder" },
    },
  ]);
  expect((await request.get("/api/events")).status()).toBe(405);
});

test("code send limits: 60-second resend, 5 an hour per email, 20 an hour per IP, used code refused", async ({
  request,
  isMobile,
}) => {
  test.skip(isMobile, "API limits are the same on every screen size");
  const email = makeEmail();
  // The server takes the IP from the connection, not from a header the
  // client sends, so a client can't dodge the per-IP limit.
  const send = (to: string) =>
    request.post("/api/auth/email-otp/send-verification-otp", {
      headers: { origin, "cf-connecting-ip": "203.0.113.9" },
      data: { email: to, type: "sign-in" },
    });

  expect((await send(email)).status()).toBe(200);
  const tooSoon = await send(email);
  expect(tooSoon.status()).toBe(429);
  expect(await tooSoon.json()).toMatchObject({ code: "RESEND_TOO_SOON" });
  expect((await tooSoon.json()).message).toMatch(/Please wait \d+ seconds/);

  // Sends 2 to 5 in the hour are allowed once the minute has passed.
  for (let i = 2; i <= 5; i++) {
    await skipResendWait(db, email);
    expect((await send(email)).status(), `send ${i}`).toBe(200);
  }
  await skipResendWait(db, email);
  const sixth = await send(email);
  expect(sixth.status()).toBe(429);
  expect(await sixth.json()).toMatchObject({ code: "RATE_LIMITED" });
  // The refused send emailed nothing.
  await expect
    .poll(async () => (await inboxCodes(request, email)).length)
    .toBe(5);
  // Only the newest code works: the older ones were replaced.
  const codes = await inboxCodes(request, email);
  const signIn = (otp: string) =>
    request.post("/api/auth/sign-in/email-otp", {
      headers: { origin },
      data: { email, otp },
    });
  const old = await signIn(codes[1]);
  expect(old.status()).toBe(400);
  expect((await signIn(codes[0])).status()).toBe(200);
  // A used code never works again.
  const reused = await signIn(codes[0]);
  expect(reused.status()).toBe(400);

  // Per IP: the 21st send in an hour from one address is refused, whatever
  // the email.
  const ipKeys = await db.query<{ key: string; count: number }>(
    `select key, count from directapply_auth."rateLimit" where key like 'email-code:ip:%'`,
  );
  expect(ipKeys.rows).toHaveLength(1);
  const ipKey = ipKeys.rows[0].key;
  expect(ipKey).not.toContain("203.0.113.9");
  expect(Number(ipKeys.rows[0].count)).toBe(5);
  // 15 more sends from other emails reach the limit of 20.
  for (let i = 6; i <= 20; i++) {
    await skipResendWait(db, email);
    expect((await send(makeEmail())).status(), `IP send ${i}`).toBe(200);
  }
  await skipResendWait(db, email);
  const fromBusyIp = await send(makeEmail());
  expect(fromBusyIp.status()).toBe(429);
  expect(await fromBusyIp.json()).toMatchObject({ code: "RATE_LIMITED" });
  // An hour later the window resets.
  await db.query(
    `update directapply_auth."rateLimit" set "lastRequest" = $2 where key = $1`,
    [ipKey, Date.now() - 3_700_000],
  );
  await skipResendWait(db, email);
  expect((await send(makeEmail())).status()).toBe(200);

  // Codes are stored hashed, never as the 6 digits.
  const { rows } = await db.query<{ value: string }>(
    `select value from directapply_auth.verification where identifier like 'sign-in-otp-%'`,
  );
  expect(rows.length).toBeGreaterThan(0);
  for (const row of rows) expect(row.value).not.toMatch(/^\d{6}(:|$)/);
});

test("expired code, too many tries and resend on the code screen", async ({
  page,
}) => {
  // The page clock lets the 60-second resend wait pass without waiting.
  await page.clock.install();
  const email = makeEmail();
  // The code is sent as the sign-up screen would; the new account answers
  // the questions after sign-in.
  await page.goto("/pricing");
  await sendSignUpCode(page, email);
  await page.goto("/verify");
  await expect(page).toHaveURL(/\/verify$/);
  const first = await waitForCode(page.request, email);

  // Expired: the stored code passes its 10 minutes.
  await db.query(
    `update directapply_auth.verification set "expiresAt" = now() - interval '1 minute'
     where identifier = $1`,
    [`sign-in-otp-${email}`],
  );
  await enterCode(page, first);
  await expect(page.getByRole("alert")).toContainText("This code expired");
  await expect(codeBox(page)).toBeDisabled();
  // The 60-second wait still applies, then a new code can be sent.
  await expect(
    page.getByText(/You can ask for a new code in \d+s/),
  ).toBeVisible();
  await skipResendWait(db, email);
  await page.clock.fastForward("01:01");
  await page.getByRole("button", { name: "Send a new code" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "A new code is on its way" }),
  ).toBeVisible();
  const second = await waitForCode(page.request, email, 2);
  expect(second).not.toBe(first);

  // Too many tries: five wrong codes lock this code.
  const wrong = second === "000000" ? "111111" : "000000";
  for (let left = 4; left >= 1; left--) {
    await enterCode(page, wrong);
    await expect(page.getByRole("alert")).toContainText(
      `${left} ${left === 1 ? "try" : "tries"} left`,
    );
  }
  await enterCode(page, wrong);
  await expect(page.getByRole("alert")).toContainText("Too many tries");
  await expect(codeBox(page)).toBeDisabled();
  // The server agrees: even the right code no longer works.
  const locked = await page.request.post("/api/auth/sign-in/email-otp", {
    headers: { origin },
    data: { email, otp: second },
  });
  expect(locked.status()).toBeGreaterThanOrEqual(400);
  expect(JSON.stringify(await locked.json())).toMatch(
    /TOO_MANY_ATTEMPTS|INVALID_OTP/,
  );

  // A fresh code still gets them in.
  await skipResendWait(db, email);
  await page.clock.fastForward("01:01");
  await page.getByRole("button", { name: "Send a new code" }).click();
  const third = await waitForCode(page.request, email, 3);
  await enterCode(page, third);
  await expect(page).toHaveURL(/\/onboarding\/role$/);
  // The guard keeps a signed-in, unfinished user on their step.
  await page.goto("/explore");
  await expect(page).toHaveURL(/\/onboarding\/role\?next=%2Fexplore$/);
  await page.goto("/onboarding/preferences");
  await expect(page).toHaveURL(/\/onboarding\/role/);

  const events = await eventsFor((await anonymousIdOf(page))!);
  const reasons = events
    .filter((e) => e.event_name === "code_failed")
    .map((e) => e.properties.reason);
  expect(reasons).toContain("expired");
  expect(
    reasons.filter((r) => r === "invalid_code").length,
  ).toBeGreaterThanOrEqual(4);
  const sent = events.filter((e) => e.event_name === "code_sent");
  expect(sent.map((e) => e.properties.is_resend)).toEqual([false, true, true]);
});

test("every onboarding screen works on a 360px phone, and Remote lands on results", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const email = makeEmail();

  await page.goto("/signup");
  await expect(page).toHaveURL(/\/onboarding\/role$/);
  expect(await noHorizontalOverflow(page)).toBe(true);
  // Ready to type, except on a touch screen, where the keyboard would cover
  // the popular roles.
  if (await page.evaluate(() => matchMedia("(pointer: fine)").matches))
    await expect(page.getByLabel("Search roles")).toBeFocused();
  else await expect(page.getByLabel("Search roles")).not.toBeFocused();
  // A role with no match can still be used as typed.
  await page.getByLabel("Search roles").fill("Underwater basket weaver");
  await expect(page.getByText("No roles match")).toBeVisible();
  await page
    .getByRole("button", { name: "Use “Underwater basket weaver”" })
    .click();
  await expect(
    page.getByRole("button", { name: "Underwater basket weaver" }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(await noHorizontalOverflow(page)).toBe(true);
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page).toHaveURL(/\/onboarding\/preferences$/);
  expect(await noHorizontalOverflow(page)).toBe(true);
  for (const name of [/^Remote/, /^Hybrid/, /^Office/]) {
    const box = await page.getByRole("checkbox", { name }).boundingBox();
    expect(box!.x + box!.width, String(name)).toBeLessThanOrEqual(360);
    expect(box!.height, String(name)).toBeGreaterThanOrEqual(44);
  }
  // Several work types can be picked; Continue leads to the place, then to the
  // experience question. Back, at the top, returns with the answers kept.
  const workType = page.getByRole("heading", {
    name: "How do you want to work?",
  });
  const place = page.getByRole("heading", { name: "Where do you live?" });
  const experience = page.getByRole("heading", {
    name: "How much experience do you have?",
  });
  const office = page.getByRole("checkbox", { name: /^Office/ });
  const hybrid = page.getByRole("checkbox", { name: /^Hybrid/ });
  const next = page.getByRole("button", { name: "Continue" });
  await expect(next).toBeDisabled();
  await office.click();
  await hybrid.click();
  await next.click();
  await expect(place).toBeVisible();
  expect(await noHorizontalOverflow(page)).toBe(true);
  await choosePlace(page);
  expect(await noHorizontalOverflow(page)).toBe(true);
  const back = page.getByRole("button", { name: "Back" });
  expect((await back.boundingBox())!.y).toBeLessThan(
    (await experience.boundingBox())!.y,
  );
  await back.click();
  await expect(place).toBeVisible();
  await back.click();
  await expect(workType).toBeVisible();
  await expect(office).toBeChecked();
  await expect(hybrid).toBeChecked();
  await office.click();
  await hybrid.click();
  // A reload keeps the answers given so far.
  await page.reload();
  await expect(page).toHaveURL(/\/onboarding\/preferences$/);
  // Remote, experience, the matches screen, then sign-up.
  await chooseWorkStyle(page, "Remote");

  // Sign-up repeats the count (or a plain title with none), then email and code.
  await expect(page).toHaveURL(/\/signup$/);
  await expect(
    page.getByRole("heading", {
      name: SIGN_UP_TITLE,
    }),
  ).toBeVisible({ timeout: 20000 });
  expect(await noHorizontalOverflow(page)).toBe(true);
  const sendButton = page.getByRole("button", { name: "Send code" });
  expect((await sendButton.boundingBox())!.height).toBeGreaterThanOrEqual(40);
  await askForCode(page, email);
  await expect(page).toHaveURL(/\/verify$/);
  expect(await noHorizontalOverflow(page)).toBe(true);
  // All six code boxes sit side by side inside the screen.
  const boxes = await Promise.all(
    [1, 2, 3, 4, 5, 6].map((i) => codeBox(page, i).boundingBox()),
  );
  for (const box of boxes) {
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(360);
    expect(Math.abs(box!.y - boxes[0]!.y)).toBeLessThan(1);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  await expect(codeBox(page)).toBeFocused();
  await enterCode(page, await waitForCode(page.request, email));
  await setOnboardingPassword(page);
  // /welcome fits the phone too, then "Not now" opens the job list.
  await expect(page).toHaveURL(/\/welcome$/, { timeout: 20000 });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
    timeout: 20000,
  });
  expect(await noHorizontalOverflow(page)).toBe(true);
  await leaveWelcome(page);
  await expect(page).toHaveURL(/\/explore(\?(role|q)=|$)/, { timeout: 20000 });
  expect(await noHorizontalOverflow(page)).toBe(true);
  await expect(
    page.getByText(/^No jobs match “Underwater basket weaver”/),
  ).toBeVisible();

  const events = await eventsFor((await anonymousIdOf(page))!);
  const names = events.map((e) => e.event_name);
  expect(names).toContain("preferences_completed");
  expect(names).not.toContain("preferences_skipped");
  expect(
    events.find((e) => e.event_name === "role_selected")!.properties,
  ).toEqual({ via: "free_text", role: "Underwater basket weaver" });

  // The answers given before sign-up are on the account.
  const profile = await (
    await page.request.get("/api/customer/profile")
  ).json();
  expect(profile.preferences.workplace_types).toEqual(["remote"]);
  expect(profile.preferences.roles[0].custom_role_text).toBe(
    "Underwater basket weaver",
  );
  expect(profile.profile.onboarding_next).toBe("done");
});

test("returning user signs in with their password and goes straight to jobs", async ({
  page,
  browser,
}) => {
  const email = makeEmail();
  await signUpWithCode(page, email);
  const password = await completeOnboarding(page, {
    name: "Return Tester",
    roleSearch: "Software Engineer",
    skipPreferences: true,
  });
  await page.context().clearCookies();

  const fresh = await browser.newContext({ baseURL: origin });
  try {
    const again = await fresh.newPage();
    await skipResendWait(db, email);
    // Answering the questions as a visitor, then signing in to an account
    // that already finished onboarding, keeps that account's answers.
    await again.goto("/signup");
    await completeOnboarding(again, {
      name: "Someone Else",
      roleSearch: "Product Designer",
      skipPreferences: true,
      signedOut: true,
    });
    await signInWithPassword(
      again,
      email.toUpperCase(),
      password!,
      "/login?next=%2Fcompanies",
    );
    // Onboarding is done, so they land on the page they came for.
    await expect(again).toHaveURL(/\/companies$/);
    const kept = await (
      await again.request.get("/api/customer/profile")
    ).json();
    expect(kept.preferences.roles).toHaveLength(1);
    expect(kept.preferences.roles[0].role_name).toBe("Software Engineer");
    const { rows } = await db.query(
      'select count(*)::int as n from directapply_auth."user" where lower(email) = $1',
      [email],
    );
    expect(rows[0].n).toBe(1);
  } finally {
    await fresh.close();
  }
});

test("home lists jobs for the saved role that are open to the person's country, never others", async ({
  page,
  browser,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Matching, not layout.");
  const consultant = (location_raw: string) =>
    publishJob(browser, {
      role: "Management Consultant",
      title: "Management Consultant",
      location_raw,
      workplace_type: "onsite",
    });
  const berlinJob = await consultant("Berlin, Germany");
  const puneJob = await consultant("Pune, India");
  await page.goto("/signup");
  await completeOnboarding(page, {
    roleSearch: "Management Consultant",
    workMode: "Office",
    signedOut: true,
  });
  await signUpWithCode(page, makeEmail(), "/signup");
  await expect(page).toHaveURL(/\/welcome/, { timeout: 20000 });
  await leaveWelcome(page);
  const results = page.getByRole("region", { name: "Job search results" });
  await expect(results.getByText(puneJob)).toBeVisible({ timeout: 20000 });
  await expect(results.getByText(berlinJob)).toHaveCount(0);
  const titles = await results.getByRole("heading").allTextContents();
  for (const title of titles) expect(title).toContain("Management Consultant");
  // Their own country has no chip; the Filters panel takes it off.
  await expect(page.getByRole("button", { name: /^Remove / })).toHaveCount(0);
  await page.getByRole("button", { name: /^Filters/ }).click();
  const panel = page.getByRole("dialog");
  await panel.getByRole("checkbox", { name: /^India/ }).click();
  await panel.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(results.getByText(berlinJob)).toBeVisible({ timeout: 20000 });
});

test("several roles can be picked, and the feed covers each of them", async ({
  page,
  browser,
}) => {
  // Two roles with jobs, so there are always two popular roles to pick.
  await publishDesignJob(browser);
  await publishJob(browser, {
    role: "Product Manager",
    title: "Senior Product Manager",
    location_raw: "Remote",
    workplace_type: "remote",
  });
  const email = makeEmail();
  await page.goto("/signup");
  await expect(page).toHaveURL(/\/onboarding\/role/);
  const popular = page.getByRole("group", { name: "Popular roles" });
  const chips = popular.getByRole("button");
  await expect(chips.nth(1)).toBeVisible({ timeout: 20000 });
  // A click outside the card, or Tab to another button, keeps the roles.
  await page.mouse.click(2, 300);
  await expect(chips.nth(1)).toBeVisible();
  await page.getByRole("link", { name: "Sign in" }).first().focus();
  await expect(chips.nth(1)).toBeVisible();
  await chips.nth(0).click();
  await chips.nth(1).click();
  await expect(chips.nth(0)).toHaveAttribute("aria-pressed", "true");
  await expect(chips.nth(1)).toHaveAttribute("aria-pressed", "true");
  // A second click unpicks, a third picks again.
  await chips.nth(1).click();
  await expect(chips.nth(1)).toHaveAttribute("aria-pressed", "false");
  await chips.nth(1).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await chooseWorkStyle(page, "Remote");
  await expect(page).toHaveURL(/\/signup$/);
  await askForCode(page, email);
  await enterCode(page, await waitForCode(page.request, email));
  await setOnboardingPassword(page);
  await expect(page).toHaveURL(/\/welcome/, { timeout: 20000 });
  await leaveWelcome(page);
  const saved = await (await page.request.get("/api/customer/profile")).json();
  expect(saved.preferences.roles).toHaveLength(2);
  await expect(
    page.getByRole("region", { name: "Job search results" }),
  ).toBeVisible();
});

test("email sign-up asks no password: the answers are saved and results open", async ({
  page,
}) => {
  const email = makeEmail();
  await page.goto("/signup");
  await expect(page).toHaveURL(/\/onboarding\/role/);
  await page.getByLabel("Search roles").fill("Product Designer");
  await page
    .getByRole("group", { name: "Matching roles" })
    .getByRole("button")
    .first()
    .click();
  await page
    .getByRole("button", { name: /Product Designer/ })
    .first()
    .click();
  await page.goto("/onboarding/role");
  await completeOnboarding(page, {
    name: "No Password",
    roleSearch: "Product Designer",
    skipPreferences: true,
    signedOut: true,
  });
  await askForCode(page, email);
  await enterCode(page, await waitForCode(page.request, email));
  // A password is offered, not asked for: one press skips it.
  await expect(page).toHaveURL(/\/set-password/, { timeout: 20000 });
  await skipPasswordOffer(page);
  await expect(page).toHaveURL(/\/welcome/, { timeout: 20000 });
  const saved = await (await page.request.get("/api/customer/profile")).json();
  expect(saved.profile.onboarding_next).toBe("done");
  expect(saved.preferences.roles).toHaveLength(1);
  const pw = await (await page.request.get("/api/customer/password")).json();
  expect(pw.has_password).toBe(false);
  // The old password link no longer holds anyone back.
  await page.goto("/explore");
  await expect(page).toHaveURL(/\/explore/);
});

test("quiz answers survive clicks outside, browser Back and a refresh", async ({
  page,
  browser,
}) => {
  await publishDesignJob(browser);
  await page.goto("/onboarding/role");
  const popular = page.getByRole("group", { name: "Popular roles" });
  const role = popular.getByRole("button").first();
  await role.click();
  await page.mouse.click(2, 300);
  await page.keyboard.press("Escape");
  await expect(role).toHaveAttribute("aria-pressed", "true");
  // A search for something else keeps the pick on the page.
  await page.getByLabel("Search roles").fill("zzzz");
  await expect(
    page.getByRole("group", { name: "Your picked roles" }).getByRole("button"),
  ).toHaveCount(1);
  await page.reload();
  await expect(role).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Continue" }).click();

  const hybrid = page.getByRole("checkbox", { name: /^Hybrid/ });
  await hybrid.click();
  await page.getByRole("button", { name: "Continue" }).click();
  await choosePlace(page);
  const experience = page.getByRole("heading", {
    name: "How much experience do you have?",
  });
  const place = page.getByRole("heading", { name: "Where do you live?" });
  await page.reload();
  await expect(experience).toBeVisible();
  // The browser's Back goes one question back, not two.
  await page.goBack();
  await expect(place).toBeVisible();
  await page.goForward();
  await expect(experience).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(hybrid).toBeChecked();
});

test("profile: the role list stays, and a click outside keeps unsaved picks", async ({
  page,
  browser,
}) => {
  await publishDesignJob(browser);
  await signUpWithCode(page, makeEmail());
  await completeOnboarding(page, { skipPreferences: true });
  await page.goto("/profile");
  await page
    .getByRole("button", { name: /Edit.*roles|Roles.*Edit/i })
    .first()
    .click();
  const list = page.getByRole("listbox", { name: "Search target job roles" });
  await expect(list.getByRole("option").nth(3)).toBeVisible();
  await page.getByText("Selected", { exact: true }).click();
  await expect(list).toBeVisible();
  await list.getByRole("option", { selected: false }).first().click();
  await expect(page.getByRole("dialog")).toContainText("2 of 10 chosen");
  if ((page.viewportSize()?.width ?? 0) > 800) {
    await page.mouse.click(5, 400);
    await expect(page.getByRole("dialog")).toContainText("2 of 10 chosen");
  }
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("the role step is short: no job numbers, notes or step name", async ({
  page,
  browser,
}) => {
  await publishDesignJob(browser);
  await page.goto("/onboarding/role");
  const role = page
    .getByRole("group", { name: "Popular roles" })
    .getByRole("button", { name: /Product Designer/ });
  await expect(page.getByRole("progressbar")).toHaveText("0%");
  await role.click();
  await expect(role).toHaveText("Product Designer");
  await expect(page.getByRole("progressbar")).toHaveText("25%");
  await role.click();
  await expect(page.getByRole("progressbar")).toHaveText("0%");
  await role.click();
  await expect(page.getByText("Your role", { exact: true })).toHaveCount(0);
  await expect(
    page.getByText(/Numbers show|every week|in the last 7 days/),
  ).toHaveCount(0);
  if ((page.viewportSize()?.width ?? 0) > 800) {
    const title = page.getByRole("heading", { level: 1 });
    expect((await title.boundingBox())!.height).toBeLessThan(40);
  }
});

test("a new start has nothing picked after the role; Back and Edit keep the answers", async ({
  page,
}) => {
  const pickRole = async () => {
    await expect(page).toHaveURL(/\/onboarding\/role/);
    const role = page
      .getByRole("group", { name: "Popular roles" })
      .getByRole("button")
      .first();
    await expect(role).toBeVisible();
    if ((await role.getAttribute("aria-pressed")) !== "true")
      await role.click();
    await page.getByRole("button", { name: "Continue" }).click();
  };
  const progress = page.getByRole("progressbar");
  const picked = page.getByRole("checkbox", { checked: true });
  await page.goto("/onboarding/role");
  await pickRole();
  await expect(progress).toHaveText("25%");
  await expect(progress).toHaveAttribute(
    "aria-valuetext",
    "1 of 4 questions answered",
  );
  await expect(picked).toHaveCount(0);
  await page.getByRole("checkbox", { name: /^Hybrid/ }).click();
  await expect(progress).toHaveText("50%");
  await page.getByRole("button", { name: "Continue" }).click();
  await choosePlace(page);
  await expect(progress).toHaveText("75%");
  await expect(
    page.getByRole("radio", { name: /years/, checked: true }),
  ).toHaveCount(0);
  await page.getByRole("radio", { name: /^5\+ years/ }).click();
  const edit = page.getByRole("link", { name: "Edit my answers" });
  await expect(edit).toBeVisible({ timeout: 20000 });
  await expect(
    page.getByRole("link", { name: MATCHES_BUTTON }),
  ).toHaveAttribute("href", "/signup");

  // Back opens the last question with its answer.
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("radio", { name: /^5\+ years/ })).toBeChecked();
  await expect(progress).toHaveText("100%");
  await page.goForward();
  // Edit starts at the role with every answer kept.
  await edit.click({ timeout: 20000 });
  await expect(progress).toHaveText("100%");
  await pickRole();
  await expect(page.getByRole("checkbox", { name: /^Hybrid/ })).toBeChecked();

  // Opened again from the homepage: a new start.
  await page.goto("/onboarding/role");
  await pickRole();
  await expect(progress).toHaveText("25%");
  await expect(picked).toHaveCount(0);
});

test("on a phone the main button stays at the bottom of the screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const atBottom = async (name: string | RegExp, role: "button" | "link") => {
    const button = page.getByRole(role, { name });
    await expect(button).toBeVisible({ timeout: 20000 });
    await expect
      .poll(async () => {
        const box = (await button.boundingBox())!;
        return box.y + box.height;
      })
      .toBeGreaterThan(600);
    const box = (await button.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(640);
    expect(await noHorizontalOverflow(page)).toBe(true);
  };
  await page.goto("/onboarding/role");
  await page
    .getByRole("group", { name: "Popular roles" })
    .getByRole("button")
    .first()
    .click();
  await atBottom("Continue", "button");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("checkbox", { name: /^Remote/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await choosePlace(page);
  await page.getByRole("radio", { name: /^Fresher/ }).click();
  await atBottom(MATCHES_BUTTON, "link");
});

test("the matches screen: 3 job cards in a stack, changed by dot, arrow key, swipe and click", async ({
  page,
}) => {
  // Three cards out of one stored job: only the titles and ages differ.
  const long =
    "Senior Product Designer for payments, onboarding and design systems";
  const titles = ["First job", long, "Third job"];
  await page.route(/\/api\/jobs\?/, async (route) => {
    const response = await route.fetch();
    const feed = await response.json();
    if (!feed.items?.length) return route.fulfill({ response });
    feed.items = titles.map((title, index) => ({
      ...feed.items[0],
      id: `00000000-0000-4000-8000-00000000000${index}`,
      title,
      discovered_at: new Date(Date.now() - index * 30 * 3_600_000),
    }));
    await route.fulfill({ response, json: feed });
  });
  await page.goto("/onboarding/role");
  await page
    .getByRole("group", { name: "Popular roles" })
    .getByRole("button")
    .first()
    .click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("checkbox", { name: /^Remote/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await choosePlace(page);
  await page.getByRole("radio", { name: /^5\+ years/ }).click();
  const stack = page.getByRole("region", { name: "Best fit for you" });
  // Only the card in front is read out; the title is not cut off.
  const title = stack.getByRole("heading", { level: 3 });
  await expect(title).toHaveText("First job", { timeout: 20000 });
  await expect(stack.getByText("New", { exact: true }).first()).toBeVisible();
  if (process.env.SHOT_DIR) {
    await page.waitForTimeout(800);
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/stack-new-${test.info().project.name}.png`,
    });
  }
  const dots = stack.getByRole("button");
  await expect(dots).toHaveCount(3);
  await dots.nth(1).click();
  await expect(title).toHaveText(long);
  expect(
    await title.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  ).toBe(true);
  await page.keyboard.press("ArrowRight");
  await expect(title).toHaveText("Third job");
  await expect(dots.nth(2)).toBeFocused();
  await expect(dots.nth(2)).toHaveAttribute("aria-current", "true");
  const box = (await stack.getByRole("list").first().boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 90, y, { steps: 4 });
  await page.mouse.up();
  await expect(title).toHaveText(long);
  await page.mouse.click(x, y);
  await expect(title).toHaveText("Third job");
  expect(await noHorizontalOverflow(page)).toBe(true);
});

test("the job panel: Back closes it and stays on the list, a refresh keeps it open", async ({
  page,
  browser,
}) => {
  await publishDesignJob(browser);
  await signUpWithCode(page, makeEmail());
  await completeOnboarding(page, { skipPreferences: true });
  await page.goto("/explore?discovered=any");
  const jobs = page.locator("main h3 a");
  const panel = page.getByRole("dialog");
  await jobs.first().click();
  await expect(panel).toBeVisible();
  await page.goBack();
  await expect(panel).toHaveCount(0);
  await expect(page).toHaveURL(/\/explore/);
  await expect(jobs.first()).toBeVisible();

  await jobs.first().click();
  await expect(panel).toBeVisible();
  await page.reload();
  await expect(panel).toBeVisible();
  await page.getByRole("button", { name: "Close job details" }).click();
  await expect(panel).toHaveCount(0);
  await expect(page).toHaveURL(/\/explore/);

  // Full page and back: the list again, without a dead step.
  await jobs.first().click();
  await panel.getByRole("link", { name: "Open full job page" }).click();
  await expect(page).toHaveURL(/\/jobs\//);
  await page.goBack();
  await expect(page).toHaveURL(/\/explore/);
  await expect(panel).toHaveCount(0);

  // The search list comes back on a click after Escape.
  const box = page.getByRole("searchbox", { name: "Search jobs" });
  await box.fill("designer");
  const list = page.getByRole("listbox", { name: "Job search suggestions" });
  await expect(list).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await box.click();
  await expect(list).toBeVisible();
});
