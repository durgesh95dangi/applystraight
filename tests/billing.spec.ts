import { createHmac, randomUUID } from "node:crypto";
import {
  expect,
  test,
  type APIRequestContext,
  type Browser,
} from "@playwright/test";
import { testOrigin } from "./qa-env";
import {
  chooseWorkStyle,
  clearLimits,
  completeOnboarding,
  makeEmail,
  noHorizontalOverflow,
  setOnboardingPassword,
  signUpWithCode,
  testDb,
} from "./code-auth";
import { FAKE_DODO_WEBHOOK_SECRET } from "../scripts/fake-dodo.mjs";

// Premium through Dodo Payments in test mode. The test server answers Dodo
// calls with scripts/fake-dodo.mjs, so nothing leaves the machine; webhooks
// are signed here with the same test secret.
const db = testDb();

test.beforeEach(async () => {
  await clearLimits(db);
});

test.afterAll(async () => {
  await db.end();
});

/** The plan ends (trial cancelled or plan over): the account is Free again. */
async function endPlan(email: string) {
  await db.query(
    `delete from public.customer_subscriptions
      where user_id = (select id from directapply_auth."user" where email = $1)`,
    [email],
  );
}

/** Starts the 7-day free trial through the (stand-in) checkout. */
async function startTrial(request: APIRequestContext) {
  const res = await request.post("/api/customer/billing/checkout", {
    headers: { origin: new URL(testOrigin).origin },
  });
  expect(res.status(), await res.text()).toBe(200);
  const subscriptionId = new URL((await res.json()).checkout_url).searchParams.get(
    "fake_checkout",
  )!;
  const ok = await sendWebhook(request, {
    type: "subscription.active",
    timestamp: new Date().toISOString(),
    data: { payload_type: "Subscription", subscription_id: subscriptionId },
  });
  expect(ok.status()).toBe(200);
  return subscriptionId;
}

function sign(id: string, timestamp: number, body: string, secret: string) {
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  return (
    "v1," +
    createHmac("sha256", key)
      .update(`${id}.${timestamp}.${body}`)
      .digest("base64")
  );
}

async function sendWebhook(
  request: APIRequestContext,
  event: Record<string, unknown>,
  options: { id?: string; secret?: string; timestamp?: number } = {},
) {
  const body = JSON.stringify(event);
  const id = options.id ?? `msg_${randomUUID()}`;
  const timestamp = options.timestamp ?? Math.floor(Date.now() / 1000);
  return request.post("/api/billing/dodo/webhook", {
    headers: {
      "content-type": "application/json",
      "webhook-id": id,
      "webhook-timestamp": String(timestamp),
      "webhook-signature": sign(
        id,
        timestamp,
        body,
        options.secret ?? FAKE_DODO_WEBHOOK_SECRET,
      ),
    },
    data: body,
  });
}

test("Premium checkout, signed webhook, plan on profile, and webhook safety", async ({
  page,
  request,
}) => {
  // Public status: payments on, test mode.
  const status = await request.get("/api/billing/status");
  expect(await status.json()).toEqual({ enabled: true, mode: "test" });

  // Signed-out customers cannot use billing routes.
  expect((await request.get("/api/customer/billing")).status()).toBe(401);
  expect(
    (await request.post("/api/customer/billing/checkout")).status(),
  ).toBeGreaterThanOrEqual(401);

  // A visitor sees a sign-up button on the Premium card, and the test note.
  await page.goto("/pricing");
  await expect(
    page.getByRole("link", { name: "Start your 7-day free trial" }),
  ).toBeVisible();
  await expect(page.getByText(/Test mode: no real money/)).toBeVisible();

  const email = makeEmail();
  await signUpWithCode(page, email);
  await completeOnboarding(page, {
    name: "Pat Premium",
    roleSearch: "Software Engineer",
    skipPreferences: true,
  });

  const before = await (await page.request.get("/api/customer/billing")).json();
  expect(before).toMatchObject({
    enabled: true,
    mode: "test",
    plan: "free",
    trial_days: 7,
    // No free access without a plan: the trial starts at checkout.
    trial_ends_at: null,
    trial_available: true,
    subscription: null,
  });

  // Profile shows the Free plan with Start free trial.
  await page.goto("/profile");
  const plan = page.locator("#plan");
  await expect(plan.getByText("Your plan: Free")).toBeVisible();
  await expect(plan.getByText("Test mode")).toBeVisible();
  await expect(
    plan.getByRole("button", { name: "Start free trial" }),
  ).toBeVisible();

  // The pricing page starts the 7-day trial at the (stand-in) hosted
  // checkout, where the card or UPI is added.
  await page.goto("/pricing");
  await expect(
    page.getByText(/Nothing is charged for 7 days, then \$9 a month/),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Start your 7-day free trial" })
    .click();
  await expect(page).toHaveURL(/fake_checkout=sub_fake_\d+/);
  const subscriptionId = new URL(page.url()).searchParams.get("fake_checkout")!;
  const sent = await (
    await page.request.get("/__fake-dodo/last-checkout")
  ).json();
  expect(sent.subscription_data).toEqual({ trial_period_days: 7 });

  // A webhook without a valid signature changes nothing.
  const forged = await sendWebhook(
    page.request,
    { type: "subscription.active", data: { subscription_id: subscriptionId } },
    {
      secret: "whsec_" + Buffer.from("wrong-secret-wrong!").toString("base64"),
    },
  );
  expect(forged.status()).toBe(401);
  const stale = await sendWebhook(
    page.request,
    { type: "subscription.active", data: { subscription_id: subscriptionId } },
    { timestamp: Math.floor(Date.now() / 1000) - 3600 },
  );
  expect(stale.status()).toBe(401);
  expect(
    (await (await page.request.get("/api/customer/billing")).json()).plan,
  ).toBe("free");

  // The signed subscription.active event turns Premium on.
  const id = `msg_${randomUUID()}`;
  const event = {
    business_id: "bus_test",
    type: "subscription.active",
    timestamp: new Date().toISOString(),
    data: { payload_type: "Subscription", subscription_id: subscriptionId },
  };
  const ok = await sendWebhook(page.request, event, { id });
  expect(ok.status()).toBe(200);
  // Dodo retries deliveries; the same webhook-id is handled once.
  const again = await sendWebhook(page.request, event, { id });
  expect(await again.json()).toMatchObject({ duplicate: true });

  const after = await (await page.request.get("/api/customer/billing")).json();
  expect(after.plan).toBe("premium");
  expect(after.subscription).toMatchObject({
    status: "active",
    cancel_at_period_end: false,
    can_manage: true,
    trialing: true,
  });
  expect(after.trial_available).toBe(false);
  // The first charge is when the 7 free days end.
  const firstCharge = new Date(after.subscription.current_period_end).getTime();
  expect(firstCharge - Date.now()).toBeGreaterThan(6.9 * 86_400_000);
  expect(firstCharge - Date.now()).toBeLessThanOrEqual(7 * 86_400_000);

  const { rows } = await db.query(
    `select s.mode, s.status, s.provider_subscription_id
       from public.customer_subscriptions s
       join directapply_auth."user" u on u.id = s.user_id
      where u.email = $1`,
    [email],
  );
  expect(rows).toEqual([
    {
      mode: "test",
      status: "active",
      provider_subscription_id: subscriptionId,
    },
  ]);

  // Back from checkout, the profile shows Premium and Manage billing.
  await page.goto("/profile?billing=done#plan");
  await expect(plan.getByText("Your plan: Premium free trial")).toBeVisible();
  await expect(plan.getByText(/Free until .*, then \$9 a month/)).toBeVisible();
  await expect(plan.getByText(/Your free trial has started/)).toBeVisible();
  // This account already has a password: none is offered.
  await expect(plan.getByRole("link", { name: "Set a password" })).toHaveCount(
    0,
  );
  await expect(
    plan.getByRole("button", { name: "Manage billing" }),
  ).toBeVisible();
  expect(await noHorizontalOverflow(page)).toBe(true);

  // A second checkout is refused; the pricing page links to Manage.
  expect(
    (
      await page.request.post("/api/customer/billing/checkout", {
        headers: { origin: new URL(page.url()).origin },
      })
    ).status(),
  ).toBe(409);
  await page.goto("/pricing");
  await expect(
    page.getByRole("link", { name: "You have Premium · Manage" }),
  ).toBeVisible();

  // Manage billing opens the (stand-in) customer portal.
  await page.goto("/profile#plan");
  await plan.getByRole("button", { name: "Manage billing" }).click();
  await expect(page).toHaveURL(/fake_portal=1/);

  // When Dodo cannot be read, the delivery fails (502) so Dodo retries it,
  // and the retry with the same webhook-id is handled, not skipped.
  const retryId = `msg_${randomUUID()}`;
  const unknownEvent = {
    type: "subscription.renewed",
    data: { subscription_id: "sub_does_not_exist" },
  };
  const unknown = await sendWebhook(page.request, unknownEvent, {
    id: retryId,
  });
  expect(unknown.status()).toBe(502);
  const retried = await sendWebhook(page.request, unknownEvent, {
    id: retryId,
  });
  expect(retried.status()).toBe(502);
});

test("Monthly plan: UPI for India, cancel and keep from the profile, failed renewal and recovery", async ({
  page,
}) => {
  const origin = new URL(testOrigin).origin;
  const email = makeEmail();
  await signUpWithCode(page, email);
  await completeOnboarding(page, {
    name: "Asha Monthly",
    roleSearch: "Software Engineer",
    skipPreferences: true,
  });

  // A buyer in India: checkout opens with India as the billing country, UPI
  // offered next to cards, and a small card-mandate ceiling.
  await page.setExtraHTTPHeaders({ "cf-ipcountry": "IN" });
  await page.goto("/pricing");
  await page
    .getByRole("button", { name: "Start your 7-day free trial" })
    .click();
  await expect(page).toHaveURL(/fake_checkout=sub_fake_\d+/);
  await page.setExtraHTTPHeaders({});
  const subscriptionId = new URL(page.url()).searchParams.get("fake_checkout")!;
  const sent = await (
    await page.request.get("/__fake-dodo/last-checkout")
  ).json();
  expect(sent).toMatchObject({
    billing_address: { country: "IN" },
    mandate_min_amount_inr_paise: 200000,
    return_url: `${origin}/profile?billing=done#plan`,
    subscription_data: { trial_period_days: 7 },
  });
  expect(sent.allowed_payment_method_types).toEqual(
    expect.arrayContaining(["upi_intent", "credit", "debit"]),
  );

  const webhook = (type: string) =>
    sendWebhook(page.request, {
      type,
      timestamp: new Date().toISOString(),
      data: { payload_type: "Subscription", subscription_id: subscriptionId },
    });
  // Back from checkout before Dodo confirms: no second Go Premium, and the
  // card switches to Premium by itself once the webhook lands.
  await page.goto("/profile?billing=done#plan");
  await expect(page.getByText(/We're confirming your payment/)).toBeVisible();
  await expect(
    page.locator("#plan").getByRole("button", { name: "Start free trial" }),
  ).toHaveCount(0);
  expect((await webhook("subscription.active")).status()).toBe(200);
  await expect(page.getByText(/Your free trial has started/)).toBeVisible({
    timeout: 10_000,
  });

  // Cancel from the profile: asks first, keeps Premium to the end of the month.
  await page.goto("/profile#plan");
  const plan = page.locator("#plan");
  await expect(plan.getByText("Your plan: Premium")).toBeVisible();
  await expect(
    plan.getByText("Billed every month until you cancel."),
  ).toBeVisible();
  await plan.getByRole("button", { name: "Cancel Premium" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByText("Cancel Premium?")).toBeVisible();
  await dialog.getByRole("button", { name: "Keep Premium" }).click();
  await expect(dialog).toBeHidden();
  await plan.getByRole("button", { name: "Cancel Premium" }).click();
  await dialog.getByRole("button", { name: "Cancel Premium" }).click();
  await expect(plan.getByText(/Your plan is cancelled/)).toBeVisible();
  await expect(plan.getByText(/Premium ends on/)).toBeVisible();
  let billing = await (await page.request.get("/api/customer/billing")).json();
  expect(billing.plan).toBe("premium");
  expect(billing.subscription).toMatchObject({
    cancel_at_period_end: true,
    can_cancel: false,
    can_resume: true,
  });
  expect(await noHorizontalOverflow(page)).toBe(true);

  // Changed their mind: keep Premium.
  await plan.getByRole("button", { name: "Keep Premium" }).click();
  await expect(
    plan.getByText("Premium will keep renewing every month."),
  ).toBeVisible();
  await expect(plan.getByText(/Free until .*, then \$9 a month/)).toBeVisible();
  billing = await (await page.request.get("/api/customer/billing")).json();
  expect(billing.subscription.cancel_at_period_end).toBe(false);

  // The monthly renewal fails (card declined, UPI mandate not paid): Dodo puts
  // the plan on hold. Premium pauses and the profile asks to update payment.
  await page.request.post(`/__fake-dodo/subscriptions/${subscriptionId}`, {
    data: {
      status: "on_hold",
      next_billing_date: new Date(Date.now() - 3_600_000).toISOString(),
    },
  });
  expect((await webhook("payment.failed")).status()).toBe(200);
  billing = await (await page.request.get("/api/customer/billing")).json();
  expect(billing.plan).toBe("free");
  expect(billing.subscription).toMatchObject({
    status: "on_hold",
    payment_problem: true,
    can_cancel: false,
  });
  // Same page with a new #hash does not reload, so reload to read it again.
  await page.reload();
  await expect(plan.getByText(/last payment didn't go through/)).toBeVisible();
  await expect(
    plan.getByRole("button", { name: "Update payment method" }),
  ).toBeVisible();
  await expect(plan.getByRole("button", { name: "Go Premium" })).toHaveCount(0);
  // Buying again would charge twice; the server sends them to billing instead.
  const second = await page.request.post("/api/customer/billing/checkout", {
    headers: { origin },
  });
  expect(second.status()).toBe(409);
  expect((await second.json()).code).toBe("PAYMENT_PROBLEM");
  // The pricing page sends them to fix the payment, not to a second checkout.
  await page.goto("/pricing");
  await expect(
    page.getByRole("link", { name: "Update payment method" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Go Premium" })).toHaveCount(0);
  await page.goto("/profile#plan");
  await plan.getByRole("button", { name: "Update payment method" }).click();
  await expect(page).toHaveURL(/fake_portal=1/);

  // The customer updates their payment method and the late payment succeeds.
  await page.request.post(`/__fake-dodo/subscriptions/${subscriptionId}`, {
    data: {
      status: "active",
      next_billing_date: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    },
  });
  expect((await webhook("payment.succeeded")).status()).toBe(200);
  billing = await (await page.request.get("/api/customer/billing")).json();
  expect(billing.plan).toBe("premium");
  expect(billing.subscription.payment_problem).toBe(false);

  // The plan ends for good (cancelled and the month is over): back to Free.
  await page.request.post(`/__fake-dodo/subscriptions/${subscriptionId}`, {
    data: {
      status: "cancelled",
      next_billing_date: new Date(Date.now() - 60_000).toISOString(),
    },
  });
  expect((await webhook("subscription.cancelled")).status()).toBe(200);
  billing = await (await page.request.get("/api/customer/billing")).json();
  expect(billing.plan).toBe("free");
  // ...and they can buy Premium again, without a second free trial.
  const again = await page.request.post("/api/customer/billing/checkout", {
    headers: { origin },
  });
  expect(again.status()).toBe(200);
  const resent = await (
    await page.request.get("/__fake-dodo/last-checkout")
  ).json();
  expect(resent.subscription_data).toBeUndefined();
  expect(billing.trial_available).toBe(false);
  await page.goto("/pricing");
  await expect(page.getByRole("button", { name: "Go Premium" })).toBeVisible();
});

test("Free customers: 2 newest jobs in full on /welcome, the rest locked with the price; Premium unlocks", async ({
  page,
}) => {
  const email = makeEmail();
  await signUpWithCode(page, email);
  // No plan yet: the 7-day trial only starts at checkout.
  // Onboarding without leaving /welcome: role, Remote, then the password.
  await expect(page).toHaveURL(/\/onboarding\/role/);
  await page.getByLabel("Search roles").fill("Software Engineer");
  await page
    .getByRole("group", { name: "Matching roles" })
    .getByRole("button")
    .first()
    .click();
  await page.getByRole("button", { name: "Continue" }).click();
  await setOnboardingPassword(page);
  await chooseWorkStyle(page, "Remote");
  await expect(page).toHaveURL(/\/welcome$/, { timeout: 20000 });

  // Two newest in full (company shown), the third blurred with "Unlock all"
  // and the price, when there are at least three this week.
  const latest = page.getByRole("region", { name: "Newest for you" });
  const shown = await latest.getByRole("link", { name: /^View job:/ }).count();
  const unlockAll = page.getByRole("button", {
    name: /^Unlock all .*\$9\/month$/,
  });
  if ((await latest.count()) > 0) {
    expect(shown).toBeLessThanOrEqual(2);
    if (shown === 2) await expect(unlockAll).toBeVisible();
  }
  await expect(
    page.getByRole("button", { name: "Get Premium for $9/month" }),
  ).toBeVisible();

  // The job list: every card hides the company and offers Unlock; the bar
  // at the bottom starts checkout.
  await page.getByRole("link", { name: "Not now, show me my jobs" }).click();
  await expect(page).toHaveURL(/\/explore/);
  const bar = page.getByRole("region", { name: "Unlock Premium" });
  await expect(bar).toBeVisible();
  const results = page.getByRole("region", { name: "Job search results" });
  await expect(results.getByRole("link", { name: /^View job:/ })).toHaveCount(
    0,
  );
  if ((await results.getByRole("heading").count()) > 0)
    await expect(
      results.getByRole("link", { name: /^Unlock / }).first(),
    ).toBeVisible();
  expect(await noHorizontalOverflow(page)).toBe(true);
  await expect(
    bar.getByText("Try every job free for 7 days, then $9/month."),
  ).toBeVisible();
  await bar.getByRole("button", { name: "Start 7-day free trial" }).click();
  await expect(page).toHaveURL(/fake_checkout=sub_fake_\d+/);
  const subscriptionId = new URL(page.url()).searchParams.get("fake_checkout")!;

  // Trial started: everything opens, no bar.
  const ok = await sendWebhook(page.request, {
    type: "subscription.active",
    timestamp: new Date().toISOString(),
    data: { payload_type: "Subscription", subscription_id: subscriptionId },
  });
  expect(ok.status()).toBe(200);
  await page.goto("/explore");
  await expect(
    page.getByRole("region", { name: "Job search results" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Unlock Premium" }),
  ).toHaveCount(0);
  await expect(
    page
      .getByRole("region", { name: "Job search results" })
      .getByRole("link", { name: /^Unlock / }),
  ).toHaveCount(0);
});

test("Free trial: 7 days from checkout with a card or UPI, nothing open before it", async ({
  page,
}) => {
  const email = makeEmail();
  await signUpWithCode(page, email);
  await page.request.post("/api/customer/onboarding/complete", {
    headers: { origin: new URL(testOrigin).origin },
    data: { open_to_any_role: true, open_to_any_location: true },
  });

  // Signed up but no trial yet: companies and apply links stay hidden, and
  // the bar offers the 7-day trial.
  await page.goto("/explore");
  const bar = page.getByRole("region", { name: "Unlock Premium" });
  await expect(
    bar.getByRole("button", { name: "Start 7-day free trial" }),
  ).toBeVisible();
  expect(await noHorizontalOverflow(page)).toBe(true);
  let billing = await (await page.request.get("/api/customer/billing")).json();
  expect(billing).toMatchObject({
    plan: "free",
    trial_ends_at: null,
    trial_available: true,
  });

  // Starting the trial (card or UPI added at checkout) opens everything.
  await startTrial(page.request);
  billing = await (await page.request.get("/api/customer/billing")).json();
  expect(billing.plan).toBe("premium");
  expect(billing.subscription.trialing).toBe(true);
  await page.goto("/explore");
  await expect(
    page.getByRole("region", { name: "Job search results" }),
  ).toBeVisible();
  await expect(bar).toHaveCount(0);
  // Back from checkout: signed up with a code only, so a password is
  // offered now, optional.
  await page.goto("/profile?billing=done#plan");
  await expect(
    page.locator("#plan").getByText("Your plan: Premium free trial"),
  ).toBeVisible();
  await expect(
    page.locator("#plan").getByRole("link", { name: "Set a password" }),
  ).toHaveAttribute("href", "/set-password?next=%2Fprofile%23plan");

  // Cancelled during the trial: when it ends, the paywall is back.
  await endPlan(email);
  await page.goto("/explore");
  await expect(
    bar.getByRole("button", { name: "Start 7-day free trial" }),
  ).toBeVisible();
});

async function publishJob(browser: Browser) {
  const context = await browser.newContext({ baseURL: testOrigin });
  const origin = testOrigin;
  try {
    const email = `admin-${randomUUID()}@example.test`;
    const password = `${randomUUID()}Aa1!`;
    const signup = await context.request.post("/api/auth/sign-up/email", {
      headers: { origin },
      data: { name: "Billing Admin", email, password },
    });
    const { user } = await signup.json();
    await db.query(
      `update directapply_auth."user" set role = $1, "emailVerified" = true where id = $2`,
      ["admin", user.id],
    );
    await context.request.post("/api/auth/sign-in/email", {
      headers: { origin },
      data: { email, password },
    });
    const { rows: role } = await db.query<{ id: string }>(
      `select id from public.job_roles where name = $1 limit 1`,
      ["Product Designer"],
    );
    const unique = randomUUID().slice(0, 8);
    const company = await context.request.post("/api/admin/companies", {
      headers: { origin },
      data: {
        name: `Hidden Co ${unique}`,
        website_url: `https://hidden-${unique}.example.test`,
        careers_url: `https://hidden-${unique}.example.test/careers`,
        headquarters_country: "United States",
        status: "active",
      },
    });
    expect(company.status(), await company.text()).toBe(201);
    const created = await context.request.post("/api/admin/jobs", {
      headers: { origin },
      data: {
        company_id: (await company.json()).id,
        input: {
          title: `Senior Product Designer ${unique}`,
          description_html: `<p>Join Hidden Co ${unique} and do useful work. Read more at hidden-${unique}.example.test.</p>`,
          location_raw: "Remote",
          apply_url: `https://careers.example.test/jobs/${randomUUID()}`,
          source_published_at: new Date().toISOString(),
        },
        selections: {
          workplace_type: "remote",
          remote_eligibility: "worldwide",
          remote_eligible_countries: [],
          remote_eligible_regions: [],
          employment_type: "full_time",
          seniority_level: "senior",
          ...(role[0] ? { normalized_role_id: role[0].id } : {}),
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
          reason: "Billing E2E",
        },
      },
    );
    expect(published.status(), await published.text()).toBe(200);
    return {
      id: String(job.id),
      title: `Senior Product Designer ${unique}`,
      company: `Hidden Co ${unique}`,
    };
  } finally {
    await context.close();
  }
}

test("Server hides company and apply link from guests and Free accounts after the trial", async ({
  page,
  request,
  browser,
}) => {
  const published = await publishJob(browser);
  // The job becomes public once it has been checked (a few seconds).
  await expect
    .poll(
      async () => (await request.get(`/api/jobs/${published.id}`)).status(),
      {
        timeout: 60000,
      },
    )
    .toBe(200);
  // Guests: every job in the list without company or apply link.
  const guestList = await (
    await request.get(`/api/jobs/recent?limit=50`)
  ).json();
  expect(guestList.items.length).toBeGreaterThan(0);
  for (const job of guestList.items) {
    expect(job).toMatchObject({
      company_name: "",
      company_slug: "",
      company_logo_url: null,
      apply_url: "",
      slug: job.id,
    });
  }
  const first = guestList.items.find(
    (j: { id: string }) => j.id === published.id,
  );
  expect(first).toBeTruthy();
  const guestDetail = await (await request.get(`/api/jobs/${first.id}`)).json();
  expect(guestDetail.job).toMatchObject({
    company_name: "",
    apply_url: "",
    company_website_url: null,
    company_careers_url: null,
  });
  expect(guestDetail.more_company_jobs).toEqual([]);
  expect(guestDetail.canonical_slug).toBe(first.id);
  // The description names the company and its website: both blanked out.
  const guestText = `${guestDetail.job.description_html} ${guestDetail.job.description_text}`;
  expect(guestText).not.toContain("Hidden Co");
  expect(guestText).not.toContain(".example.test");
  expect(guestText).toContain("Join the company");
  // Searching the company's name finds nothing, and no company suggestions
  // or company filter list.
  const byName = await (
    await request.get(`/api/jobs?q=${encodeURIComponent(published.company)}`)
  ).json();
  expect(byName.items.map((j: { id: string }) => j.id)).not.toContain(
    published.id,
  );
  const suggestions = await (
    await request.get(
      `/api/jobs/suggestions?q=${encodeURIComponent(published.company)}`,
    )
  ).json();
  expect(
    suggestions.suggestions.filter(
      (s: { type: string }) => s.type === "company",
    ),
  ).toEqual([]);
  const facets = await (await request.get("/api/jobs/filters")).json();
  expect(facets.companies).toEqual([]);
  expect(
    (
      await request.post(`/api/jobs/${first.id}/apply-click`, {
        headers: { origin: testOrigin },
        data: { source_context: "job_detail" },
      })
    ).status(),
  ).toBe(403);

  // A new account that started its free trial sees everything.
  const email = makeEmail();
  await signUpWithCode(page, email);
  await startTrial(page.request);
  const trialList = await (
    await page.request.get(`/api/jobs/recent?limit=50`)
  ).json();
  expect(
    trialList.items.some((j: { company_name: string }) => j.company_name),
  ).toBe(true);
  expect(trialList.items.every((j: { apply_url: string }) => j.apply_url)).toBe(
    true,
  );
  const trialDetail = await (
    await page.request.get(`/api/jobs/${first.id}`)
  ).json();
  expect(trialDetail.job.company_name).not.toBe("");
  expect(trialDetail.job.description_html).toContain(published.company);
  // In the trial, the company's name does find its job.
  const trialByName = await (
    await page.request.get(
      `/api/jobs?q=${encodeURIComponent(published.company)}`,
    )
  ).json();
  expect(trialByName.items.map((j: { id: string }) => j.id)).toContain(
    published.id,
  );

  // Trial over: hidden again, also in the job page and a company's job list.
  await endPlan(email);
  const freeList = await (
    await page.request.get(`/api/jobs/recent?limit=50`)
  ).json();
  expect(freeList.items.length).toBeGreaterThan(0);
  expect(
    freeList.items.every(
      (j: { company_name: string; apply_url: string }) =>
        !j.company_name && !j.apply_url,
    ),
  ).toBe(true);
  const freeDetail = await (
    await page.request.get(`/api/jobs/${first.id}`)
  ).json();
  expect(freeDetail.job.company_name).toBe("");
  const companySlug = trialDetail.job.company_slug as string;
  const companyJobs = await (
    await page.request.get(`/api/companies/${companySlug}/jobs`)
  ).json();
  expect(companyJobs.items).toEqual([]);
  // A company filter is ignored rather than telling whose jobs they are.
  const all = await (await page.request.get("/api/jobs?limit=1")).json();
  const filtered = await (
    await page.request.get(`/api/jobs?company=${companySlug}&limit=1`)
  ).json();
  expect(filtered.total).toBe(all.total);

  // The job page in the browser: company hidden, unlock button.
  await page.request.post("/api/customer/onboarding/complete", {
    headers: { origin: testOrigin },
    data: { open_to_any_role: true, open_to_any_location: true },
  });
  await page.goto(`/jobs/${first.id}`);
  await expect(
    page.getByRole("heading", { name: published.title }),
  ).toBeVisible({ timeout: 20000 });
  await expect(page.getByText("Company hidden").first()).toBeVisible();
  await expect(page.getByText(/Hidden Co/)).toHaveCount(0);
  await expect(
    page.locator("button:visible", { hasText: "Unlock to apply" }).first(),
  ).toBeVisible();

  // Guest job page: sign up instead of checkout.
  const guest = await browser.newContext({ baseURL: testOrigin });
  const guestPage = await guest.newPage();
  await guestPage.goto(`/jobs/${first.id}`);
  await expect(guestPage.getByText("Company hidden").first()).toBeVisible();
  await expect(guestPage.getByText(/Hidden Co/)).toHaveCount(0);
  await expect(
    guestPage
      .locator("a:visible", { hasText: "Sign up free to apply" })
      .first(),
  ).toBeVisible();
  await guest.close();
});
