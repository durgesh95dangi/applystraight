import { createHmac, randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import {
  clearLimits,
  completeOnboarding,
  makeEmail,
  noHorizontalOverflow,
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
    page.getByRole("link", { name: "Create an account to go Premium" }),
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
    subscription: null,
  });

  // Profile shows the Free plan with Go Premium.
  await page.goto("/profile");
  const plan = page.locator("#plan");
  await expect(plan.getByText("Your plan: Free")).toBeVisible();
  await expect(plan.getByText("Test mode")).toBeVisible();

  // Go Premium on the pricing page goes to the (stand-in) hosted checkout.
  await page.goto("/pricing");
  await page.getByRole("button", { name: "Go Premium" }).click();
  await expect(page).toHaveURL(/fake_checkout=sub_fake_\d+/);
  const subscriptionId = new URL(page.url()).searchParams.get("fake_checkout")!;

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
  });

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
  await expect(plan.getByText("Your plan: Premium")).toBeVisible();
  await expect(plan.getByText(/Renews on/)).toBeVisible();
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
