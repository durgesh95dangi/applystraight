import { createHmac, generateKeyPairSync, randomUUID } from "node:crypto";
import {
  expect,
  test,
  type APIRequestContext,
  type Browser,
} from "@playwright/test";
import {
  parseIndexingKey,
  runGoogleIndexing,
} from "../server/customer/google-indexing";
import { testOrigin } from "./qa-env";
import {
  chooseWorkStyle,
  clearLimits,
  completeOnboarding,
  endTrial,
  enterCode,
  makeEmail,
  noHorizontalOverflow,
  setClosedDaysAgo,
  setFoundDaysAgo,
  setOnboardingPassword,
  setSignedUpAt,
  signUpWithCode,
  testDb,
  waitForCode,
} from "./code-auth";
import { FAKE_DODO_WEBHOOK_SECRET } from "../scripts/fake-dodo.mjs";
import {
  FREE_TRIAL_ON,
  TRIAL_DAYS_SLOT,
  TRIAL_OFFER as OFFER,
} from "../src/shared/paywall";
import {
  PREMIUM_OFFER_TEXT,
  WEEKLY_INTRO_ENDED_AT,
  WEEKLY_INTRO_ON,
} from "../src/shared/premium-plans";

/** The days a new database starts with (database/migrations, free_trial_days). */
const TRIAL_DAYS = 14;
const TRIAL_OFFER = OFFER.replace(TRIAL_DAYS_SLOT, String(TRIAL_DAYS));

// Premium through Dodo Payments in test mode. The test server answers Dodo
// calls with scripts/fake-dodo.mjs, so nothing leaves the machine; webhooks
// are signed here with the same test secret.
const db = testDb();
const DAY = 86_400_000;
/** Accounts created before this keep 14 free days (server/billing/dodo.ts). */
const OLD_TRIAL_CUTOFF = Date.parse("2026-12-21T13:00:00Z");

// The $1 first week is off for now (src/shared/premium-plans.ts). These follow
// the switch, so the same tests hold when it is sold again.
const weeklyFirstPay = WEEKLY_INTRO_ON ? "Start for $1" : "Get Premium for $5";
/** What a first weekly checkout tells Dodo: 0 turns the product's trial off. */
const weeklyFirstTrial = WEEKLY_INTRO_ON ? undefined : { trial_period_days: 0 };

test.beforeEach(async () => {
  await clearLimits(db);
});

test.afterAll(async () => {
  await db.end();
});

/** The plan ends (plan over, record removed): the account is Free again. */
async function endPlan(email: string) {
  await db.query(
    `delete from public.customer_subscriptions
      where user_id = (select id from directapply_auth."user" where email = $1)`,
    [email],
  );
}

/** Buys Premium (monthly) through the (stand-in) checkout. */
async function buyPremium(request: APIRequestContext) {
  const res = await request.post("/api/customer/billing/checkout", {
    headers: { origin: new URL(testOrigin).origin },
  });
  expect(res.status(), await res.text()).toBe(200);
  const subscriptionId = new URL(
    (await res.json()).checkout_url,
  ).searchParams.get("fake_checkout")!;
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
  expect(await status.json()).toMatchObject({
    enabled: true,
    mode: "test",
    plans: ["monthly", "weekly"],
  });

  // Signed-out customers cannot use billing routes.
  expect((await request.get("/api/customer/billing")).status()).toBe(401);
  expect(
    (await request.post("/api/customer/billing/checkout")).status(),
  ).toBeGreaterThanOrEqual(401);

  // Two plans, monthly picked first. A visitor signs up first.
  await page.goto("/pricing");
  await expect(page.getByRole("radio")).toHaveCount(2);
  await expect(page.getByRole("radio", { name: /^Monthly/ })).toBeChecked();
  await expect(page.getByText("Recommended")).toBeVisible();
  await expect(
    page.getByText("About 30% cheaper than paying weekly"),
  ).toBeVisible();
  const start = (name: string) =>
    page.getByRole("link", {
      name: FREE_TRIAL_ON ? "Start free trial" : name,
      exact: true,
    });
  await expect(start("Get Premium for $14.99")).toBeVisible();
  await page.getByRole("radio", { name: /^Weekly/ }).click();
  await expect(
    page.getByText(WEEKLY_INTRO_ON ? "Then $5 a week" : "Renews every week", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(start(weeklyFirstPay)).toBeVisible();
  // No free trial without the launch offer (Durga, 29 Dec 2026).
  if (!FREE_TRIAL_ON)
    await expect(page.getByText(/free trial|no card needed/i)).toHaveCount(0);
  // The two plans sit side by side; one above the other on a phone.
  const [monthlyCard, weeklyCard] = await Promise.all(
    [/^Monthly/, /^Weekly/].map((name) =>
      page
        .locator("label", { has: page.getByRole("radio", { name }) })
        .boundingBox(),
    ),
  );
  if (page.viewportSize()!.width >= 640) {
    expect(monthlyCard!.y).toBe(weeklyCard!.y);
    expect(monthlyCard!.height).toBe(weeklyCard!.height);
    expect(weeklyCard!.x).toBeGreaterThan(monthlyCard!.x);
  } else expect(weeklyCard!.y).toBeGreaterThan(monthlyCard!.y);
  await expect(
    page.getByText("Secure checkout by Dodo Payments"),
  ).toBeVisible();
  await page.getByText("Billing details").click();
  await expect(page.getByText(/Test mode: no real money/)).toBeVisible();

  const email = makeEmail();
  await signUpWithCode(page, email);
  await completeOnboarding(page, {
    name: "Pat Premium",
    roleSearch: "Software Engineer",
    skipPreferences: true,
  });

  await endTrial(db, email);
  const before = await (await page.request.get("/api/customer/billing")).json();
  expect(before).toMatchObject({
    enabled: true,
    mode: "test",
    plan: "free",
    trial_ends_at: null,
    intro_available: WEEKLY_INTRO_ON,
    plans: ["monthly", "weekly"],
    subscription: null,
  });

  // Profile shows the Free plan and leads to the plans.
  await page.goto("/profile");
  const plan = page.locator("#plan");
  await expect(plan.getByText("Your plan: Free")).toBeVisible();
  await expect(plan.getByText("Test mode")).toBeVisible();
  await expect(plan.getByRole("link", { name: "Get Premium" })).toBeVisible();

  // The plan picked before signing up is still picked.
  await page.goto("/pricing");
  await expect(page.getByRole("radio", { name: /^Weekly/ })).toBeChecked();
  await page.getByRole("button", { name: weeklyFirstPay }).click();
  await expect(page).toHaveURL(/fake_checkout=sub_fake_\d+/);
  const subscriptionId = new URL(page.url()).searchParams.get("fake_checkout")!;
  const sent = await (
    await page.request.get("/__fake-dodo/last-checkout")
  ).json();
  // The $1 week is set on the weekly product, so checkout turns it off while
  // it isn't sold, and must not replace it when it is.
  expect(sent.subscription_data).toEqual(weeklyFirstTrial);
  expect(sent.discount_codes).toBeUndefined();
  expect(sent.product_cart).toEqual([
    { product_id: "pdt_test_weekly", quantity: 1 },
  ]);
  expect(sent.metadata.plan).toBe("weekly");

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
    first_period: WEEKLY_INTRO_ON,
    plan: "weekly",
  });
  expect(after.intro_available).toBe(false);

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

  // Back from checkout: the jobs home says Premium is on. What the checkout
  // added to the address, such as the email, is gone from it.
  await page.goto(
    `/explore?billing=done&subscription_id=${subscriptionId}&status=active&email=${encodeURIComponent(email)}`,
  );
  await expect(page.getByText(/Payment received/)).toBeVisible();
  await expect(page).toHaveURL(/\/explore$/);
  await expect(page.getByRole("heading", { name: "Your jobs" })).toBeVisible();
  // This account already has a password: none is offered.
  await expect(page.getByRole("link", { name: "Set a password" })).toHaveCount(
    0,
  );
  expect(await noHorizontalOverflow(page)).toBe(true);
  if (process.env.SHOT_DIR)
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/paid-home-${test.info().project.name}.png`,
    });
  // Said once, not after a reload.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your jobs" })).toBeVisible();
  await expect(page.getByText(/Payment received/)).toHaveCount(0);
  // A checkout opened before the change still comes back to the profile.
  await page.goto("/profile?billing=done&status=active#plan");
  await expect(page).toHaveURL(/\/explore$/);
  await expect(page.getByText(/Payment received/)).toBeVisible();

  // The profile shows Premium and Manage billing.
  await page.goto("/profile#plan");
  await expect(plan.getByText("Your plan: Premium, weekly")).toBeVisible();
  await expect(
    plan.getByText(
      WEEKLY_INTRO_ON
        ? /You paid \$1 for the first week\. The next payment is \$5 on /
        : /Renews on /,
    ),
  ).toBeVisible();
  await expect(
    plan.getByText(/^\$5 a week, renews until you cancel\./),
  ).toBeVisible();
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

  // The first $5 is paid: a normal week from here on.
  const change = async (data: Record<string, unknown>) => {
    await page.request.post(`/__fake-dodo/subscriptions/${subscriptionId}`, {
      data,
    });
    const sentEvent = await sendWebhook(page.request, {
      ...event,
      type: "subscription.renewed",
      timestamp: new Date().toISOString(),
    });
    expect(sentEvent.status()).toBe(200);
    return (await page.request.get("/api/customer/billing")).json();
  };
  const renewed = await change({
    next_billing_date: new Date(Date.now() + 14 * 86_400_000).toISOString(),
  });
  expect(renewed.plan).toBe("premium");
  expect(renewed.subscription).toMatchObject({
    first_period: false,
    plan: "weekly",
  });
  await page.goto("/profile");
  await expect(plan.getByText(/Renews on /)).toBeVisible();

  // Moved to a product that isn't one of the two plans: Premium stops, the
  // profile still opens, and the account can buy a plan.
  const other = await change({ product_id: "pdt_something_else" });
  expect(other).toMatchObject({ plan: "free", subscription: null });
  await page.reload();
  await expect(plan.getByText("Your plan: Free")).toBeVisible();
  await expect(plan.getByRole("link", { name: "Get Premium" })).toBeVisible();
  // Back on the weekly product, Premium is back.
  expect((await change({ product_id: "pdt_test_weekly" })).plan).toBe(
    "premium",
  );
});

test("A new account gets its free days from sign-up, then a reminder, then the plans", async ({
  page,
}) => {
  test.skip(!FREE_TRIAL_ON, "The launch offer is off (src/shared/paywall.ts)");
  const email = makeEmail();
  await signUpWithCode(page, email);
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

  const billing = async () =>
    (await page.request.get("/api/customer/billing")).json();
  expect(await billing()).toMatchObject({
    plan: "free",
    subscription: null,
  });
  const signedUp = (
    await db.query<{ at: Date }>(
      'select "createdAt" at from directapply_auth."user" where email = $1',
      [email],
    )
  ).rows[0].at.getTime();
  expect((await billing()).trial_ends_at).toBe(
    new Date(signedUp + TRIAL_DAYS * DAY).toISOString(),
  );
  // Nothing under the footer, also with the button bar of a phone.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const footer = document.querySelector("footer")!;
        return Math.abs(
          Math.round(
            document.documentElement.scrollHeight -
              window.scrollY -
              footer.getBoundingClientRect().bottom,
          ),
        );
      }),
    )
    .toBe(0);
  if (process.env.SHOT_DIR)
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/welcome-trial-${test.info().project.name}.png`,
      fullPage: true,
    });
  expect(await noHorizontalOverflow(page)).toBe(true);

  await expect(page.getByText("Your free trial is on")).toBeVisible();
  await expect(page.getByText(/nothing is charged when it ends/)).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(0);
  expect(await noHorizontalOverflow(page)).toBe(true);
  await page.getByRole("link", { name: "See all my jobs" }).click();
  await expect(page).toHaveURL(/\/explore/);
  const bar = page.getByRole("region", { name: "Get Premium" });
  await expect(
    page.getByRole("region", { name: "Job search results" }),
  ).toBeVisible();
  await expect(bar).toHaveCount(0);
  await page.goto("/profile#plan");
  const plan = page.locator("#plan");
  await expect(plan.getByText("Your plan: Free trial")).toBeVisible();

  // Someone who pays during the trial is told that the plan starts today.
  await page.goto("/pricing");
  await expect(page.getByText(/Your free trial is on until/)).toBeVisible();
  await expect(page.getByText(/your paid plan starts today/)).toBeVisible();

  // The last days: a reminder. Then the free plan, with nothing charged.
  const nearEnd = Date.now() - (TRIAL_DAYS - 1.5) * DAY;
  await setSignedUpAt(db, email, new Date(nearEnd));
  await page.goto("/explore");
  await expect(bar.getByText(/Your free trial ends in 2 days/)).toBeVisible();
  await endTrial(db, email);
  expect(await billing()).toMatchObject({
    plan: "free",
    trial_ends_at: null,
    subscription: null,
  });
  await page.goto("/explore");
  await expect(bar.getByText(/To apply, get Premium/)).toBeVisible();
  await page.goto("/profile#plan");
  await expect(plan.getByText(/Your plan: Free(?! trial)/)).toBeVisible();
});

test("Accounts from before 21 Dec 2026 keep their 14 days, and a $1 week bought before keeps its first week", async ({
  page,
}) => {
  const email = makeEmail();
  await signUpWithCode(page, email);
  const billing = async () =>
    (await page.request.get("/api/customer/billing")).json();
  const lastOld = new Date(OLD_TRIAL_CUTOFF - 1000);
  await setSignedUpAt(db, email, lastOld);
  const oldEnd = lastOld.getTime() + 14 * DAY;
  expect((await billing()).trial_ends_at).toBe(
    oldEnd > Date.now() ? new Date(oldEnd).toISOString() : null,
  );
  test.skip(!WEEKLY_INTRO_ENDED_AT, "The $1 week is on sale again.");
  const ended = WEEKLY_INTRO_ENDED_AT!.getTime();
  const weekly = async (startedAt: number) => {
    await db.query(
      `insert into public.customer_subscriptions
         (user_id, mode, provider_customer_id, provider_subscription_id,
          product_id, status, current_period_end, started_at)
       select id, 'test', 'cus_w_' || id, 'sub_w_' || id, 'pdt_test_weekly',
              'active', $2, $3
         from directapply_auth."user" where email = $1
       on conflict (user_id, mode) do update set
         current_period_end = excluded.current_period_end,
         started_at = excluded.started_at`,
      [email, new Date(startedAt + 7 * DAY), new Date(startedAt)],
    );
    return (await billing()).subscription.first_period;
  };
  expect(await weekly(ended + 60_000)).toBe(false);
  expect(await weekly(ended - DAY)).toBe(true);
  await page.request.post("/api/customer/onboarding/complete", {
    headers: { origin: new URL(testOrigin).origin },
    data: { open_to_any_role: true, open_to_any_location: true },
  });
  await page.goto("/profile#plan");
  await expect(
    page
      .locator("#plan")
      .getByText(
        /You paid \$1 for the first week\. The next payment is \$5 on /,
      ),
  ).toBeVisible();
});

test("Only the two plans give Premium: another product, or none, never does", async ({
  page,
}, testInfo) => {
  const email = `billing-other-${testInfo.project.name}-${Date.now()}@example.com`;
  await signUpWithCode(page, email);
  await completeOnboarding(page, {
    name: "Other Product",
    roleSearch: "Software Engineer",
    skipPreferences: true,
  });
  await endTrial(db, email);
  const billing = async () =>
    (await page.request.get("/api/customer/billing")).json();
  const free = {
    plan: "free",
    subscription: null,
    intro_available: WEEKLY_INTRO_ON,
  };
  const checkout = await page.request.post("/api/customer/billing/checkout", {
    headers: { origin: new URL(testOrigin).origin },
    data: { plan: "weekly" },
  });
  const id = new URL((await checkout.json()).checkout_url).searchParams.get(
    "fake_checkout",
  )!;
  const deliver = async (product: string | null) => {
    await page.request.post(`/__fake-dodo/subscriptions/${id}`, {
      data: { product_id: product },
    });
    const sent = await sendWebhook(page.request, {
      type: "subscription.active",
      timestamp: new Date().toISOString(),
      data: { payload_type: "Subscription", subscription_id: id },
    });
    expect(sent.status()).toBe(200);
  };
  const rows = async () =>
    (
      await db.query(
        `select s.product_id from public.customer_subscriptions s
           join directapply_auth."user" u on u.id = s.user_id
          where u.email = $1`,
        [email],
      )
    ).rows;
  // A correctly signed, active subscription to something else: nothing saved.
  for (const product of ["pdt_something_else", null]) {
    await deliver(product);
    expect(await billing()).toMatchObject(free);
    expect(await rows()).toEqual([]);
  }

  // An old record of another product: Free, and every page still works.
  await db.query(
    `insert into public.customer_subscriptions
       (user_id, mode, provider_customer_id, provider_subscription_id,
        product_id, status, current_period_end, created_at)
     select id, 'test', 'cus_old_' || id, 'sub_old_' || id, 'pdt_something_else',
            'active', now() + interval '20 days', now() - interval '40 days'
       from directapply_auth."user" where email = $1`,
    [email],
  );
  // It was active once, so the $1 week is used.
  expect(await billing()).toMatchObject({ ...free, intro_available: false });
  await page.goto("/profile#plan");
  await expect(
    page.locator("#plan").getByText("Your plan: Free"),
  ).toBeVisible();

  // It doesn't stand in the way of a real plan.
  await deliver("pdt_test_weekly");
  expect(await billing()).toMatchObject({
    plan: "premium",
    intro_available: false,
    subscription: { plan: "weekly" },
  });
  expect(await rows()).toEqual([{ product_id: "pdt_test_weekly" }]);
});

test("A failed first payment leaves the first offer open, a plan that ran closes it", async ({
  page,
}, testInfo) => {
  const email = `billing-failed-${testInfo.project.name}-${Date.now()}@example.com`;
  await signUpWithCode(page, email);
  await completeOnboarding(page, {
    name: "Failed First",
    roleSearch: "Software Engineer",
    skipPreferences: true,
  });
  await endTrial(db, email);
  const billing = async () =>
    (await page.request.get("/api/customer/billing")).json();
  /** Starts a weekly checkout; returns its id and what we sent to Dodo. */
  const checkout = async () => {
    const res = await page.request.post("/api/customer/billing/checkout", {
      headers: { origin: new URL(testOrigin).origin },
      data: { plan: "weekly" },
    });
    expect(res.status(), await res.text()).toBe(200);
    const sent = await (
      await page.request.get("/__fake-dodo/last-checkout")
    ).json();
    const id = new URL((await res.json()).checkout_url).searchParams.get(
      "fake_checkout",
    )!;
    return { id, sent };
  };
  const deliver = async (id: string, status: string) => {
    await page.request.post(`/__fake-dodo/subscriptions/${id}`, {
      data: { status },
    });
    const sent = await sendWebhook(page.request, {
      type: `subscription.${status}`,
      timestamp: new Date().toISOString(),
      data: { payload_type: "Subscription", subscription_id: id },
    });
    expect(sent.status()).toBe(200);
  };

  // The first payment fails: still Free, the same price, free to try again.
  const first = await checkout();
  expect(first.sent.subscription_data).toEqual(weeklyFirstTrial);
  await deliver(first.id, "failed");
  expect(await billing()).toMatchObject({
    plan: "free",
    intro_available: WEEKLY_INTRO_ON,
    subscription: { status: "failed", payment_problem: false },
  });
  await page.goto("/profile#plan");
  const plan = page.locator("#plan");
  await expect(plan.getByText("Your plan: Free")).toBeVisible();
  await expect(plan.getByText(PREMIUM_OFFER_TEXT)).toBeVisible();
  await expect(plan.getByRole("link", { name: "Get Premium" })).toBeVisible();
  await page.goto("/pricing");
  await page.getByRole("radio", { name: /^Weekly/ }).click();
  await expect(
    page.getByRole("button", { name: weeklyFirstPay }),
  ).toBeVisible();

  // The second try works, days after the first: a normal first week.
  await db.query(
    `update public.customer_subscriptions
        set created_at = now() - interval '30 days'
      where user_id = (select id from directapply_auth."user" where email = $1)`,
    [email],
  );
  const second = await checkout();
  expect(second.sent.subscription_data).toEqual(weeklyFirstTrial);
  await deliver(second.id, "active");
  expect(await billing()).toMatchObject({
    plan: "premium",
    intro_available: false,
    subscription: { plan: "weekly", first_period: WEEKLY_INTRO_ON },
  });

  // That plan ends, then a new payment fails. The status is "failed" again,
  // but a plan did run, so weekly is $5 now.
  await deliver(second.id, "expired");
  expect((await billing()).intro_available).toBe(false);
  const third = await checkout();
  expect(third.sent.subscription_data).toEqual({ trial_period_days: 0 });
  await deliver(third.id, "failed");
  expect(await billing()).toMatchObject({
    plan: "free",
    intro_available: false,
    subscription: { status: "failed" },
  });
  expect((await checkout()).sent.subscription_data).toEqual({
    trial_period_days: 0,
  });
  await page.goto("/pricing");
  await page.getByRole("radio", { name: /^Weekly/ }).click();
  await expect(
    page.getByRole("button", { name: "Get Premium for $5" }),
  ).toBeVisible();
});

test("The plan a visitor picks is still picked after sign-up", async ({
  page,
}) => {
  test.skip(FREE_TRIAL_ON, "Everyone starts with the free trial.");
  await page.goto("/pricing");
  await page.getByRole("radio", { name: /^Weekly/ }).click();
  await page.getByRole("link", { name: weeklyFirstPay }).click();
  await completeOnboarding(page, {
    roleSearch: "Software Engineer",
    skipPreferences: true,
    signedOut: true,
  });
  await expect(page).toHaveURL(/next=%2Fpricing%3Fplan%3Dweekly/);
  // The emailed code can be opened in a new tab: only the address carries it.
  await page.evaluate(() => sessionStorage.removeItem("applystraight.plan"));
  const email = makeEmail();
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page).toHaveURL(/\/verify/);
  await enterCode(page, await waitForCode(page.request, email));

  await expect(page).toHaveURL(/\/pricing\?plan=weekly$/, { timeout: 20000 });
  await expect(page.getByRole("radio", { name: /^Weekly/ })).toBeChecked();
  await expect(
    page.getByRole("button", { name: weeklyFirstPay }),
  ).toBeVisible();
  // Another pick is kept too, also after a reload.
  await page.getByRole("radio", { name: /^Monthly/ }).click();
  await expect(page).toHaveURL(/plan=monthly$/);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Get Premium for $14.99" }),
  ).toBeVisible();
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
  await endTrial(db, email);

  // A buyer in India: checkout opens with India as the billing country, UPI
  // offered next to cards, and a small card-mandate ceiling.
  await page.setExtraHTTPHeaders({ "cf-ipcountry": "IN" });
  await page.goto("/pricing");
  await page.getByRole("button", { name: "Get Premium for $14.99" }).click();
  await expect(page).toHaveURL(/fake_checkout=sub_fake_\d+/);
  await page.setExtraHTTPHeaders({});
  const subscriptionId = new URL(page.url()).searchParams.get("fake_checkout")!;
  const sent = await (
    await page.request.get("/__fake-dodo/last-checkout")
  ).json();
  expect(sent).toMatchObject({
    billing_address: { country: "IN" },
    mandate_min_amount_inr_paise: 300000,
    product_cart: [{ product_id: "pdt_test_monthly", quantity: 1 }],
    return_url: `${origin}/explore?billing=done`,
  });
  expect(sent.discount_codes).toBeUndefined();
  // Monthly never starts with a trial.
  expect(sent.subscription_data).toEqual({ trial_period_days: 0 });
  expect(sent.allowed_payment_method_types).toEqual(
    expect.arrayContaining(["upi_intent", "credit", "debit"]),
  );

  const webhook = (type: string) =>
    sendWebhook(page.request, {
      type,
      timestamp: new Date().toISOString(),
      data: { payload_type: "Subscription", subscription_id: subscriptionId },
    });
  // The payment failed: says so, with a way to try again.
  await page.goto("/explore?billing=done&status=failed");
  await expect(page.getByText(/Your payment didn't go through/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Try again" })).toHaveAttribute(
    "href",
    "/pricing",
  );
  await expect(page).toHaveURL(/\/explore$/);

  // Back from checkout before Dodo confirms: no Get Premium bar, and it
  // switches to Premium by itself once the webhook lands.
  await page.goto("/explore?billing=done&status=active");
  await expect(page.getByText(/We're confirming your payment/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your jobs" })).toBeVisible();
  const bar = page.getByRole("region", { name: "Get Premium" });
  await expect(bar).toHaveCount(0);
  expect((await webhook("subscription.active")).status()).toBe(200);
  await expect(page.getByText(/Payment received/)).toBeVisible({
    timeout: 10_000,
  });
  await expect(page).toHaveURL(/\/explore$/);
  await expect(bar).toHaveCount(0);

  // Cancel from the profile: asks first, keeps Premium to the end of the month.
  await page.goto("/profile#plan");
  const plan = page.locator("#plan");
  await expect(plan.getByText("Your plan: Premium, monthly")).toBeVisible();
  await expect(plan.getByText(/Renews on /)).toBeVisible();
  await expect(
    plan.getByText(/^\$14\.99 a month, renews until you cancel\./),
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
  await expect(plan.getByText("Premium will keep renewing.")).toBeVisible();
  await expect(plan.getByText(/Renews on /)).toBeVisible();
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
  await expect(plan.getByRole("link", { name: "Get Premium" })).toHaveCount(0);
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
  await expect(
    page.getByRole("button", { name: /Get Premium|Start for/ }),
  ).toHaveCount(0);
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
  // ...and they can buy Premium again, without the $1 week: weekly sends 0
  // trial days, so it is $5 from the start.
  const again = await page.request.post("/api/customer/billing/checkout", {
    headers: { origin },
    data: { plan: "weekly" },
  });
  expect(again.status()).toBe(200);
  const resent = await (
    await page.request.get("/__fake-dodo/last-checkout")
  ).json();
  expect(resent.subscription_data).toEqual({ trial_period_days: 0 });
  expect(resent.product_cart[0].product_id).toBe("pdt_test_weekly");
  expect(resent.discount_codes).toBeUndefined();
  expect(billing.intro_available).toBe(false);
  await page.goto("/pricing");
  await page.getByRole("radio", { name: /^Weekly/ }).click();
  await expect(
    page.getByRole("button", { name: "Get Premium for $5" }),
  ).toBeVisible();
  await expect(page.getByText("Renews every week")).toBeVisible();
  await expect(
    page.getByText("for the first week", { exact: true }),
  ).toHaveCount(0);
});

test("Free customers: open jobs on /welcome, the two plans, then every job with companies shown", async ({
  page,
}) => {
  const email = makeEmail();
  await signUpWithCode(page, email);
  await endTrial(db, email);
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

  // Both plans with their prices, monthly picked first.
  await expect(page.getByText("Apply to every job with Premium")).toBeVisible();
  await expect(page.getByRole("radio", { name: /^Monthly/ })).toBeChecked();
  await expect(
    page.getByRole("button", { name: "Get Premium for $14.99" }),
  ).toBeVisible();
  await page.getByRole("radio", { name: /^Weekly/ }).click();
  await expect(
    page.getByRole("button", { name: weeklyFirstPay }),
  ).toBeVisible();
  await page.getByRole("radio", { name: /^Monthly/ }).click();
  await expect(
    page.getByText("Secure checkout by Dodo Payments"),
  ).toBeVisible();
  expect(await noHorizontalOverflow(page)).toBe(true);

  // The job list opens in full; the bar at the bottom leads to the plans.
  await page.getByRole("link", { name: "Not now, show me my jobs" }).click();
  await expect(page).toHaveURL(/\/explore/);
  const bar = page.getByRole("region", { name: "Get Premium" });
  await expect(bar).toBeVisible();
  await expect(bar.getByText(PREMIUM_OFFER_TEXT)).toBeVisible();
  const results = page.getByRole("region", { name: "Job search results" });
  if ((await results.getByRole("heading").count()) > 0)
    await expect(
      results.getByRole("link", { name: /^View job:/ }).first(),
    ).toBeVisible();
  expect(await noHorizontalOverflow(page)).toBe(true);
  await bar.getByRole("link", { name: "Get Premium" }).click();
  await expect(page).toHaveURL(/\/pricing$/);
  await page.getByRole("button", { name: "Get Premium for $14.99" }).click();
  await expect(page).toHaveURL(/fake_checkout=sub_fake_\d+/);
  const subscriptionId = new URL(page.url()).searchParams.get("fake_checkout")!;

  // Paid: no bar.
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
  await expect(bar).toHaveCount(0);
});

test("The Premium bar: there before paying, gone after, back when the plan ends", async ({
  page,
}) => {
  const email = makeEmail();
  await signUpWithCode(page, email);
  await endTrial(db, email);
  await page.request.post("/api/customer/onboarding/complete", {
    headers: { origin: new URL(testOrigin).origin },
    data: { open_to_any_role: true, open_to_any_location: true },
  });

  // Signed up, no plan yet: the bar leads to the plans.
  await page.goto("/explore");
  const bar = page.getByRole("region", { name: "Get Premium" });
  await expect(bar.getByRole("link", { name: "Get Premium" })).toBeVisible();
  expect(await noHorizontalOverflow(page)).toBe(true);
  let billing = await (await page.request.get("/api/customer/billing")).json();
  expect(billing).toMatchObject({
    plan: "free",
    trial_ends_at: null,
    intro_available: WEEKLY_INTRO_ON,
  });

  // A plan we don't sell is refused; no plan means the monthly one.
  const bogus = await page.request.post("/api/customer/billing/checkout", {
    headers: { origin: new URL(testOrigin).origin },
    data: { plan: "quarterly" },
  });
  expect(bogus.status()).toBe(400);
  expect((await bogus.json()).code).toBe("UNKNOWN_PLAN");

  // Paying (card or UPI at checkout) opens everything.
  await buyPremium(page.request);
  const monthlyCheckout = await (
    await page.request.get("/__fake-dodo/last-checkout")
  ).json();
  expect(monthlyCheckout.product_cart[0].product_id).toBe("pdt_test_monthly");
  billing = await (await page.request.get("/api/customer/billing")).json();
  expect(billing.plan).toBe("premium");
  expect(billing.subscription.first_period).toBe(false);
  await page.goto("/explore");
  await expect(
    page.getByRole("region", { name: "Job search results" }),
  ).toBeVisible();
  await expect(bar).toHaveCount(0);
  // Back from checkout: signed up with a code only, so a password is
  // offered now, optional.
  await page.goto("/explore?billing=done");
  await expect(
    page.getByRole("link", { name: "Set a password" }),
  ).toHaveAttribute("href", "/set-password?next=%2Fexplore");

  // The plan ends: the paywall is back.
  await endPlan(email);
  await page.goto("/explore");
  await expect(bar.getByRole("link", { name: "Get Premium" })).toBeVisible();
});

/** foundDaysAgo sets the day we first found the job, before it goes public. */
async function publishJob(
  browser: Browser,
  foundDaysAgo = 0,
  closedDaysAgo?: number,
) {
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
    const applyUrl = `https://careers.example.test/jobs/${randomUUID()}`;
    const company = await context.request.post("/api/admin/companies", {
      headers: { origin },
      data: {
        name: `Early Co ${unique}`,
        website_url: `https://early-${unique}.example.test`,
        careers_url: `https://early-${unique}.example.test/careers`,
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
          description_html: `<p>Join Early Co ${unique} and do useful work. Apply at ${applyUrl} today, or on <a href="https://early-${unique}.example.test/careers?team=design">our careers page</a>. Read <a href="https://benefits-${unique}.example.test/info">our benefits</a>.</p>`,
          location_raw: "Remote",
          apply_url: applyUrl,
          source_published_at: new Date().toISOString(),
        },
        selections: {
          workplace_type: "remote",
          // Google for Jobs data needs a country.
          remote_eligibility: "country_restricted",
          remote_eligible_countries: ["US"],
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
    if (foundDaysAgo) await setFoundDaysAgo(db, job.id, foundDaysAgo);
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
    if (closedDaysAgo !== undefined) {
      const closed = await context.request.post(
        `/api/admin/jobs/${job.id}/actions`,
        {
          headers: { origin },
          data: {
            action: "close",
            expected_version: (await published.json()).job.version,
            reason: "Billing E2E",
          },
        },
      );
      expect(closed.status(), await closed.text()).toBe(200);
      if (closedDaysAgo) await setClosedDaysAgo(db, job.id, closedDaysAgo);
    }
    return {
      id: String(job.id),
      title: `Senior Product Designer ${unique}`,
      company: `Early Co ${unique}`,
      applyUrl,
      websiteUrl: `https://early-${unique}.example.test`,
      careersUrl: `https://early-${unique}.example.test/careers`,
      benefitsUrl: `https://benefits-${unique}.example.test/info`,
    };
  } finally {
    await context.close();
  }
}

const html = async (request: APIRequestContext, path: string) =>
  (await request.get(path, { headers: { accept: "text/html" } })).text();

test("Launch offer: every detail is open, an account has the apply link for its free days, then the plans", async ({
  page,
  request,
  browser,
}) => {
  test.skip(!FREE_TRIAL_ON, "The launch offer is off (src/shared/paywall.ts)");
  const job = await publishJob(browser);
  await expect
    .poll(async () => (await request.get(`/api/jobs/${job.id}`)).status(), {
      timeout: 60000,
    })
    .toBe(200);
  // A guest gets everything but the apply link, also inside the description.
  const answer = await (await request.get(`/api/jobs/${job.id}`)).json();
  expect(answer.job).toMatchObject({ apply_url: "", apply_locked: true });
  expect(answer.job.description_html).toContain("and do useful work");
  expect(answer.job.source_published_at).not.toBeNull();
  const path = `/jobs/${answer.canonical_slug}`;
  const click = (from: APIRequestContext) =>
    from.post(`/api/jobs/${job.id}/apply-click`, {
      headers: { origin: testOrigin },
      data: { source_context: "job_detail" },
    });
  const refused = await click(request);
  expect(refused.status()).toBe(401);
  for (const text of [
    JSON.stringify(answer),
    await refused.text(),
    await (await request.get("/api/jobs/recent?limit=50")).text(),
    await html(request, path),
    await html(request, "/explore"),
    await html(request, `/companies/${answer.job.company_slug}`),
  ])
    expect(text).not.toContain(job.applyUrl);
  expect(await html(request, path)).toContain("and do useful work");

  await page.goto(path);
  await page.getByText("Read full description", { exact: true }).click();
  await expect(page.getByText("and do useful work").first()).toBeVisible();
  const signUp = page.locator("a:visible", { hasText: "Sign up to apply" });
  await expect(signUp).toHaveAttribute("href", /^\/signup\?next=%2Fjobs%2F/);
  await expect(
    page.getByText(TRIAL_OFFER).locator("visible=true"),
  ).toBeVisible();
  await expect(page.getByText(/Premium/)).toHaveCount(0);
  expect(await noHorizontalOverflow(page)).toBe(true);
  const shot = async (name: string) => {
    if (process.env.SHOT_DIR)
      await page.screenshot({
        path: `${process.env.SHOT_DIR}/${name}-${test.info().project.name}.png`,
      });
  };
  await shot("job-guest");
  for (const [name, address] of [
    ["home", "/"],
    ["pricing", "/pricing"],
  ]) {
    await page.goto(address);
    await expect(
      page.getByText(TRIAL_OFFER).locator("visible=true").first(),
    ).toBeVisible();
    expect(await noHorizontalOverflow(page)).toBe(true);
    await shot(name);
  }

  // From the button: the questions, sign-up, then back on this job.
  const email = makeEmail();
  await signUpWithCode(page, email);
  const bar = page.getByRole("region", { name: "Get Premium" });
  await expect(bar).toHaveCount(0);
  await shot("welcome");
  await page.request.post("/api/customer/onboarding/complete", {
    headers: { origin: testOrigin },
    data: { open_to_any_role: true, open_to_any_location: true },
  });
  await page.goto(path);
  await expect(
    page.locator("a:visible", { hasText: "Apply directly" }),
  ).toHaveAttribute("href", job.applyUrl);
  await expect(page.getByText(TRIAL_OFFER)).toHaveCount(0);
  await shot("job-signed-in");
  expect((await (await click(page.request)).json()).apply_url).toBe(
    job.applyUrl,
  );
  for (const address of ["/explore", "/profile", "/companies"]) {
    await page.goto(address);
    await expect(page.locator("main")).not.toBeEmpty();
    await page.waitForLoadState("networkidle");
    await expect(bar).toHaveCount(0);
  }

  // The free days are over: still every detail, and the plans to apply.
  await endTrial(db, email);
  const later = await click(page.request);
  expect(later.status()).toBe(403);
  expect(await later.text()).not.toContain(job.applyUrl);
  await page.goto(path);
  await page.getByText("Read full description", { exact: true }).click();
  await expect(page.getByText("and do useful work").first()).toBeVisible();
  expect(await page.content()).not.toContain(job.applyUrl);
  await shot("job-trial-over");
  await page
    .locator("a:visible", { hasText: "Apply with Premium" })
    .first()
    .click();
  await expect(page).toHaveURL(/\/pricing/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Your free trial is over. Pick a plan to apply.",
  );
  // The plans are what the person sees first, not the middle of the page.
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
  await expect(page.getByRole("radio")).toHaveCount(2);
  await expect(
    page.getByRole("button", { name: "Get Premium for $14.99" }),
  ).toBeVisible();
  expect(await noHorizontalOverflow(page)).toBe(true);
  await shot("pricing-trial-over");

  // Paid: the link is back.
  await buyPremium(page.request);
  expect((await (await click(page.request)).json()).apply_url).toBe(
    job.applyUrl,
  );
});

test("Company names are public; the apply link is only for Premium, however old the job is", async ({
  page,
  request,
  browser,
}) => {
  test.skip(FREE_TRIAL_ON, "The launch offer opens the details to everyone.");
  const fresh = await publishJob(browser);
  const older = await publishJob(browser, 40);
  for (const { id } of [fresh, older])
    await expect
      .poll(async () => (await request.get(`/api/jobs/${id}`)).status(), {
        timeout: 60000,
      })
      .toBe(200);

  // Guests see both companies, and no apply link.
  const list = await (await request.get("/api/jobs/recent?limit=50")).json();
  const inList = (id: string) =>
    list.items.find((job: { id: string }) => job.id === id);
  expect(inList(fresh.id)).toMatchObject({
    company_name: fresh.company,
    apply_url: "",
    apply_locked: true,
  });
  expect(inList(fresh.id)).not.toHaveProperty("apply_opens_at");
  const guestFresh = await (await request.get(`/api/jobs/${fresh.id}`)).json();
  expect(guestFresh.job).toMatchObject({
    company_name: fresh.company,
    apply_url: "",
    apply_locked: true,
    company_careers_url: null,
  });
  // The link is nowhere in the answer, not even inside the description.
  expect(JSON.stringify(guestFresh)).not.toContain(fresh.applyUrl);
  // Nor is the company's text, or anything else that is for Premium.
  for (const secret of [
    "and do useful work",
    "our careers page",
    fresh.careersUrl,
    fresh.benefitsUrl,
    fresh.websiteUrl,
  ])
    expect(JSON.stringify(guestFresh)).not.toContain(secret);
  expect(guestFresh.job).toMatchObject({
    description_html: null,
    description_text: null,
    description_excerpt: null,
    source_published_at: null,
    salary_ranges: [],
    skills: [],
    company_website_url: null,
  });
  expect(JSON.stringify(list)).not.toContain("and do useful work");
  // The company's own pages follow the same rule.
  const companySlug = guestFresh.job.company_slug;
  for (const path of [
    `/api/companies/${companySlug}`,
    `/api/companies/${companySlug}/jobs`,
    `/api/companies?q=${encodeURIComponent(fresh.company)}`,
  ]) {
    const answer = await (await request.get(path)).text();
    expect(answer).toContain(fresh.company);
    expect(answer).not.toContain(fresh.websiteUrl);
  }
  expect(await html(request, `/companies/${companySlug}`)).not.toContain(
    fresh.websiteUrl,
  );
  const guestOlder = await (await request.get(`/api/jobs/${older.id}`)).json();
  expect(guestOlder.job).toMatchObject({
    company_name: older.company,
    apply_url: "",
    apply_locked: true,
    company_careers_url: null,
  });
  expect(JSON.stringify(guestOlder)).not.toContain(older.applyUrl);
  const click = (id: string) =>
    request.post(`/api/jobs/${id}/apply-click`, {
      headers: { origin: testOrigin },
      data: { source_context: "job_detail" },
    });
  expect((await click(fresh.id)).status()).toBe(403);
  expect((await click(older.id)).status()).toBe(403);

  // The page search engines read follows the same rule.
  const freshHtml = await html(request, `/jobs/${guestFresh.canonical_slug}`);
  const olderHtmlOf = (detail: { canonical_slug: string }) =>
    html(request, `/jobs/${detail.canonical_slug}`);
  expect(freshHtml).toContain(fresh.company);
  expect(freshHtml).not.toContain(fresh.applyUrl);
  expect(freshHtml).not.toContain('"JobPosting"');
  expect(freshHtml).toContain('content="index, follow"');
  // Search engines get the same short page as a guest: two lines about the
  // job, then what Premium adds, and none of the company's text.
  for (const page of [freshHtml, await olderHtmlOf(guestOlder)]) {
    const body = page.slice(page.indexOf('<div id="root">'));
    expect(body).toContain("has a full time opening for Senior Product");
    expect(body).toContain("Full job details");
    expect(page).not.toContain("and do useful work");
    expect(page).not.toContain(fresh.websiteUrl);
    expect(page).not.toContain(older.websiteUrl);
  }
  const olderHtml = await html(request, `/jobs/${guestOlder.canonical_slug}`);
  expect(olderHtml).not.toContain('"JobPosting"');
  expect(olderHtml).not.toContain(older.applyUrl);
  expect(olderHtml).toContain('content="index, follow"');
  expect(olderHtml).toContain(
    `<link rel="canonical" href="${testOrigin}/jobs/${guestOlder.canonical_slug}"`,
  );

  // In the browser, as a guest: both ask to sign up first.
  const guest = await browser.newContext({ baseURL: testOrigin });
  const guestPage = await guest.newPage();
  // The card doesn't say the job is locked; the job page does (Durga).
  await guestPage.goto("/explore");
  await expect(guestPage.getByText(fresh.title).first()).toBeVisible({
    timeout: 20000,
  });
  await expect(guestPage.getByText(/free to apply/i)).toHaveCount(0);
  await guestPage.goto(`/jobs/${fresh.id}`);
  await expect(guestPage.getByText(fresh.company).first()).toBeVisible({
    timeout: 20000,
  });
  await expect(
    guestPage.locator("a:visible", { hasText: "Apply with Premium" }).first(),
  ).toBeVisible();
  await expect(
    guestPage.getByText(/come with Premium/).locator("visible=true"),
  ).not.toHaveCount(0);
  await expect(guestPage.getByText(/2 days|for everyone/)).toHaveCount(0);
  if (process.env.SHOT_DIR)
    await guestPage.screenshot({
      path: `${process.env.SHOT_DIR}/locked-job-${test.info().project.name}.png`,
    });
  // Company names are public, and so are their pages.
  await expect(
    guestPage.locator('a[href^="/companies/"]:visible').first(),
  ).toBeVisible();
  // The locked button leads to sign-up, never to the job.
  await expect(
    guestPage.locator("a:visible", { hasText: "Apply with Premium" }).first(),
  ).toHaveAttribute("href", /^\/signup\?next=/);
  await guestPage.goto(`/companies/${companySlug}`);
  await expect(guestPage.getByText(fresh.title).first()).toBeVisible({
    timeout: 20000,
  });
  await expect(
    guestPage.getByText(/Official (website|career page)|^LinkedIn$/),
  ).toHaveCount(0);
  if (process.env.SHOT_DIR)
    await guestPage.screenshot({
      path: `${process.env.SHOT_DIR}/company-guest-${test.info().project.name}.png`,
    });
  await guestPage.goto(`/jobs/${older.id}`);
  await expect(
    guestPage.locator("a:visible", { hasText: "Apply with Premium" }).first(),
  ).toBeVisible({ timeout: 20000 });
  await expect(guestPage.locator(`a[href="${older.applyUrl}"]`)).toHaveCount(0);
  await guest.close();

  // Premium gets the links, and loses them with the plan.
  const email = makeEmail();
  await signUpWithCode(page, email);
  // A new account has no link; Premium gives it, and takes it back at the end.
  const viewer = async ({ id } = fresh) =>
    (await (await page.request.get(`/api/jobs/${id}`)).json()).job.apply_url;
  expect(await viewer()).toBe("");
  await buyPremium(page.request);
  expect(await viewer()).toBe(fresh.applyUrl);
  expect(await viewer(older)).toBe(older.applyUrl);
  const careers = async () =>
    (await (await page.request.get(`/api/companies/${companySlug}`)).json())
      .company.careers_url;
  expect(await careers()).toBe(fresh.careersUrl);
  await page.request.post("/api/customer/onboarding/complete", {
    headers: { origin: testOrigin },
    data: { open_to_any_role: true, open_to_any_location: true },
  });
  await page.goto(`/companies/${companySlug}`);
  await expect(
    page.getByRole("link", { name: "Official career page" }),
  ).toHaveAttribute("href", fresh.careersUrl, { timeout: 20000 });
  await expect(
    page.getByRole("link", { name: "Official website" }),
  ).toBeVisible();
  // Premium opens the whole job.
  await page.goto(`/jobs/${fresh.id}`);
  await page.getByText("Read full description", { exact: true }).click();
  await expect(page.getByText("and do useful work").first()).toBeVisible();
  await expect(page.getByText("Full job details")).toHaveCount(0);
  if (process.env.SHOT_DIR)
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/premium-job-${test.info().project.name}.png`,
      fullPage: true,
    });
  await endPlan(email);
  expect(await careers()).toBeNull();
  // A Free account sees the button too; it opens the plans.
  await page.goto(`/jobs/${fresh.id}`);
  await expect(
    page.locator("a:visible", { hasText: "Apply with Premium" }).first(),
  ).toHaveAttribute("href", "/pricing", { timeout: 20000 });
  if (process.env.SHOT_DIR)
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/free-job-${test.info().project.name}.png`,
      fullPage: true,
    });
  // Two buttons in one line, and no price under them.
  const share = await page
    .locator("button:visible", { has: page.locator("svg") })
    .and(page.getByRole("button", { name: /^Share / }))
    .first()
    .boundingBox();
  const apply = await page
    .locator("a:visible", { hasText: "Apply with Premium" })
    .first()
    .boundingBox();
  expect(Math.abs(share!.y - apply!.y)).toBeLessThan(2);
  expect(share!.width).toBeLessThan(60);
  await expect(page.getByText(/\$14\.99/)).toHaveCount(0);
  await expect(page.getByText("Read full description")).toHaveCount(0);
  await expect(page.getByText("Full job details")).toBeVisible();
  expect(await page.content()).not.toContain("and do useful work");
  expect(await viewer()).toBe("");
  expect(await viewer(older)).toBe("");
});

test("A job says New for 24 hours after we found it, then the label goes by itself", async ({
  request,
  browser,
}) => {
  const fresh = await publishJob(browser);
  const older = await publishJob(browser, 2);
  for (const { id } of [fresh, older])
    await expect
      .poll(async () => (await request.get(`/api/jobs/${id}`)).status(), {
        timeout: 60000,
      })
      .toBe(200);
  const guest = await browser.newContext({ baseURL: testOrigin });
  const page = await guest.newPage();
  await page.clock.install();
  await page.goto("/explore");
  const label = (title: string) =>
    page
      .locator('[data-slot="card"]')
      .filter({ hasText: title })
      .getByText("New", { exact: true });
  await expect(page.getByText(older.title).first()).toBeVisible({
    timeout: 20000,
  });
  await expect(label(fresh.title)).toBeVisible();
  await expect(label(older.title)).toHaveCount(0);
  if (process.env.SHOT_DIR)
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/new-list-${test.info().project.name}.png`,
    });
  // The page stays open: still new after 23 hours, not after 24.
  await page.clock.fastForward("23:00:00");
  await expect(label(fresh.title)).toBeVisible();
  await page.clock.fastForward("01:00:00");
  await expect(label(fresh.title)).toHaveCount(0);

  const head = page.locator(".job-head").getByText("New", { exact: true });
  await page.clock.setSystemTime(new Date());
  await page.goto(`/jobs/${fresh.id}`);
  await expect(page.locator(".job-head")).toBeVisible({ timeout: 20000 });
  await expect(head).toBeVisible();
  if (process.env.SHOT_DIR)
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/new-job-${test.info().project.name}.png`,
    });
  await page.goto(`/jobs/${older.id}`);
  await expect(page.locator(".job-head")).toBeVisible({ timeout: 20000 });
  await expect(head).toHaveCount(0);
  await guest.close();
});

test("Job and company pages work for a reader that can't open /api/", async ({
  page,
  request,
  browser,
}) => {
  const applyButton = FREE_TRIAL_ON ? "Sign up to apply" : "Apply with Premium";
  const fresh = await publishJob(browser);
  const older = await publishJob(browser, 3);
  // What Google sees when it runs our scripts: robots.txt blocks /api/.
  await page.route("**/api/**", (route) => route.abort());
  const robots = page.locator('meta[name="robots"]');
  const appIsUp = () =>
    page.waitForFunction(() => {
      const first = document.querySelector("#root > *");
      return (
        first && Object.keys(first).some((key) => key.startsWith("__react"))
      );
    });

  // The title, description and place are the same before and after React.
  const sent = await html(request, `/jobs/${older.id}`);
  const head = `${older.title} at ${older.company}, Remote, United States`;
  const description = /name="description" content="([^"]*)"/.exec(sent)![1];
  expect(sent).toContain(`<title>${head} | ApplyStraight</title>`);
  expect(description).toContain(`${head}. Found 3 days ago`);
  const placeLine = "Remote, United States of America";
  expect(sent).toContain(`</a>, ${placeLine}</p>`);
  await page.goto(`/jobs/${older.id}`);
  await appIsUp();
  await expect(page).toHaveTitle(`${head} | ApplyStraight`);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    description,
  );
  await expect(page.locator(".job-head").getByText(placeLine)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(older.title);
  await expect(page.getByRole("heading", { name: "In short" })).toBeVisible();
  await expect(
    page.locator("a:visible", { hasText: applyButton }).first(),
  ).toBeVisible();
  expect(await page.content()).not.toContain(older.applyUrl);
  if (!FREE_TRIAL_ON) {
    await expect(page.getByText("Full job details")).toBeVisible();
    expect(await page.content()).not.toContain("and do useful work");
  } else expect(await page.content()).toContain("and do useful work");
  await expect(robots).toHaveAttribute("content", "index, follow");
  expect(await noHorizontalOverflow(page)).toBe(true);

  await page.goto(`/jobs/${fresh.id}`);
  await appIsUp();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(fresh.title);
  await expect(
    page.locator("a:visible", { hasText: applyButton }).first(),
  ).toBeVisible();
  await expect(robots).toHaveAttribute("content", "index, follow");
  expect(await page.content()).not.toContain(fresh.applyUrl);

  // One open job is enough for a page in search engines.
  const slug = (await (await request.get(`/api/jobs/${fresh.id}`)).json()).job
    .company_slug;
  const companyHtml = await html(request, `/companies/${slug}`);
  expect(companyHtml).toContain(`<title>${fresh.company} jobs | ApplyStraight`);
  expect(companyHtml).toContain('content="index, follow"');
  expect(companyHtml).toContain(fresh.title);
  expect(companyHtml).not.toContain(fresh.applyUrl);
  expect(companyHtml).not.toContain('"JobPosting"');
  await page.goto(`/companies/${slug}`);
  await appIsUp();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    `${fresh.company} jobs`,
  );
  await expect(page.getByText(fresh.title).first()).toBeVisible();
  await expect(robots).toHaveAttribute("content", "index, follow");
  expect(await noHorizontalOverflow(page)).toBe(true);

  // The job list and the companies, with their lists, for the same reader.
  for (const path of ["/explore", "/companies"]) {
    const list = await html(request, path);
    expect(list, path).toContain(
      path === "/explore" ? fresh.title : `${fresh.company} jobs`,
    );
    expect(list, path).not.toContain(fresh.applyUrl);
    await page.goto(path);
    await appIsUp();
    await expect(page.getByText(fresh.company).first()).toBeVisible();
    await expect(page.getByText(/^Unable to load/)).toHaveCount(0);
    expect(await noHorizontalOverflow(page), path).toBe(true);
  }
});

test("Google Indexing (off now, kept): one message about an open job, one about a closed one", async ({
  browser,
}) => {
  const fresh = await publishJob(browser);
  const older = await publishJob(browser, 3);
  const closed = await publishJob(browser, 5, 0);
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const key = parseIndexingKey(
    JSON.stringify({
      client_email: "indexing@example.test",
      private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
    }),
  )!;
  const sent: Array<{ url: string; type: string }> = [];
  let answer = 200;
  const google = (async (url: string, init: RequestInit) => {
    if (url === "https://oauth2.googleapis.com/token")
      return Response.json({ access_token: "test-token" });
    expect(url).toBe(
      "https://indexing.googleapis.com/v3/urlNotifications:publish",
    );
    expect(new Headers(init.headers).get("authorization")).toBe(
      "Bearer test-token",
    );
    sent.push(JSON.parse(String(init.body)));
    return new Response("{}", { status: answer });
  }) as unknown as typeof fetch;
  const run = (dailyLimit = 5000) =>
    runGoogleIndexing({
      pool: db,
      origin: "https://example.test",
      key,
      dailyLimit,
      fetch: google,
    });
  const about = (id: string) =>
    sent.filter((item) => item.url.endsWith(id)).map((item) => item.type);

  // A full quota on Google's side ends the round after one try.
  answer = 429;
  expect(await run()).toMatchObject({ stopped: 429, failed: 1, updated: 0 });
  expect(sent).toHaveLength(1);
  // Our own daily limit counts that try too.
  expect(await run(1)).toMatchObject({ updated: 0, deleted: 0, failed: 0 });
  expect(sent).toHaveLength(1);
  await db.query("delete from public.google_indexing_log");
  sent.length = 0;

  answer = 200;
  await run();
  expect(about(older.id)).toEqual(["URL_UPDATED"]);
  expect(about(closed.id)).toEqual(["URL_DELETED"]);
  expect(about(fresh.id)).toEqual([]);
  expect(
    sent.every((item) => item.url.startsWith("https://example.test/jobs/")),
  ).toBe(true);
  const before = sent.length;
  await run();
  expect(sent).toHaveLength(before);

  expect(parseIndexingKey(undefined)).toBeNull();
  expect(() => parseIndexingKey("secret, not JSON")).toThrow(/JSON key file/);
  expect(() => parseIndexingKey("secret, not JSON")).not.toThrow(/secret/);
});

test("A closed job keeps its page for 30 days, out of search engines, then is gone", async ({
  request,
  browser,
}) => {
  // The number on the matches screen counts closed and old jobs as well.
  const found = async () =>
    (await (await request.get("/api/jobs/found?role=product-designer")).json())
      .total as number;
  const before = await found();
  const recent = await publishJob(browser, 5, 0);
  const old = await publishJob(browser, 60, 40);
  expect(await found()).toBeGreaterThanOrEqual(before + 2);
  const open = (id: string) =>
    request.get(`/jobs/${id}`, { headers: { accept: "text/html" } });

  const page = await open(recent.id);
  expect(page.status()).toBe(200);
  const body = await page.text();
  expect(body).toContain("This job has closed");
  expect(body).toContain("Similar open jobs");
  expect(body).toContain('content="noindex, follow"');
  expect(body).not.toContain('"JobPosting"');
  expect(body).not.toContain(recent.applyUrl);
  expect((await open(old.id)).status()).toBe(410);

  const sitemap = await (await request.get("/sitemaps/jobs-1.xml")).text();
  expect(sitemap).not.toContain(recent.id);
  expect(sitemap).not.toContain(old.id);
});

test("The administrator changes the free trial days: every page and count follows", async ({
  page,
  browser,
}) => {
  test.skip(!FREE_TRIAL_ON, "The launch offer is off (src/shared/paywall.ts)");
  const path = "/api/admin/free-trial";
  const origin = testOrigin;
  const email = makeEmail();
  await signUpWithCode(page, email);
  /** Whole days between sign-up and the end of the trial. */
  const daysOf = async (request: APIRequestContext, address: string) => {
    const { trial_ends_at } = await (
      await request.get("/api/customer/billing")
    ).json();
    const { rows } = await db.query<{ at: Date }>(
      'select "createdAt" at from directapply_auth."user" where email = $1',
      [address],
    );
    return (Date.parse(trial_ends_at) - rows[0].at.getTime()) / DAY;
  };
  expect(await daysOf(page.request, email)).toBe(TRIAL_DAYS);
  // Only the administrator can see or change the number.
  expect((await page.request.get(path)).status()).toBe(403);
  const change = (request: APIRequestContext, days: unknown) =>
    request.patch(path, { headers: { origin }, data: { days } });
  expect((await change(page.request, 300)).status()).toBe(403);

  const admin = await browser.newContext({ baseURL: origin });
  const visitor = await browser.newContext({ baseURL: origin });
  try {
    const login = {
      email: `admin-${randomUUID()}@example.test`,
      password: `${randomUUID()}Aa1!`,
    };
    await admin.request.post("/api/auth/sign-up/email", {
      headers: { origin },
      data: { name: "Trial Admin", ...login },
    });
    await db.query(
      `update directapply_auth."user" set role = 'admin', "emailVerified" = true where email = $1`,
      [login.email],
    );
    await admin.request.post("/api/auth/sign-in/email", {
      headers: { origin },
      data: login,
    });
    for (const wrong of [0, 1, 366, 7.5, "20", null])
      expect((await change(admin.request, wrong)).status()).toBe(400);

    // Raised on the Settings page: for everybody, at once.
    const settings = await admin.newPage();
    await settings.goto("/admin/settings");
    const field = settings.getByLabel("Free trial days");
    await expect(field).toHaveValue(String(TRIAL_DAYS));
    await field.fill("20");
    await settings
      .getByRole("button", { name: "Save free trial days" })
      .click();
    await expect(
      settings.getByText("Saved. The free trial is now 20 days."),
    ).toBeVisible();
    await expect(field).toHaveValue("20");
    expect(await noHorizontalOverflow(settings)).toBe(true);
    if (process.env.SHOT_DIR)
      await settings.screenshot({
        path: `${process.env.SHOT_DIR}/admin-trial-days-${test.info().project.name}.png`,
      });
    expect(await daysOf(page.request, email)).toBe(20);
    for (const address of ["/", "/pricing", "/terms", "/llms.txt", "/signup"]) {
      const text = await html(visitor.request, address);
      expect(text, address).toMatch(/20-day free trial|content="20"/);
      expect(text, address).not.toMatch(/14-day|14 days|14 free days/);
    }
    // The same number once React draws the page.
    const guest = await visitor.newPage();
    await guest.goto("/pricing");
    await expect(guest.getByRole("heading", { level: 1 })).toHaveText(
      TRIAL_OFFER.replace("14", "20"),
    );
    await expect(guest.getByText(/first 20 days/)).toBeVisible();

    // Lowered: for new accounts. Nobody gets less than they signed up for.
    expect((await change(admin.request, 5)).status()).toBe(200);
    expect(await daysOf(page.request, email)).toBe(TRIAL_DAYS);
    const later = makeEmail();
    await signUpWithCode(guest, later);
    expect(await daysOf(guest.request, later)).toBe(5);
    const { rows } = await db.query(
      `select previous_values, new_values from directapply_auth.security_audit_log
        where event = 'free_trial.updated' order by created_at desc limit 1`,
    );
    expect(rows[0]).toEqual({
      previous_values: { days: 20 },
      new_values: { days: 5 },
    });
  } finally {
    await change(admin.request, TRIAL_DAYS);
    await visitor.close();
    await admin.close();
  }
});
