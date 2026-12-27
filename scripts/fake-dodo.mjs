// A stand-in for the Dodo Payments test API, used only by automated tests
// (DIRECTAPPLY_TEST) and by npm run dev:plans on this computer. It answers the three calls the app
// makes: create checkout, read subscription, open the customer portal.
// The secret below is not a real Dodo secret; tests sign webhooks with it.
export const FAKE_DODO_WEBHOOK_SECRET =
  "whsec_" +
  Buffer.from("applystraight-test-webhook-secret!").toString("base64");

export function fakeDodo(origin) {
  const subscriptions = new Map();
  /** The last checkout request body, for tests to check what was sent. */
  let lastCheckout = null;
  let next = 1;
  const config = {
    mode: "test",
    apiKey: "dodo_test_fake",
    webhookSecret: FAKE_DODO_WEBHOOK_SECRET,
    productIds: { monthly: "pdt_test_monthly", weekly: "pdt_test_weekly" },
  };
  async function fetchFake(input, init = {}) {
    const url = new URL(String(input));
    if (url.hostname !== "test.dodopayments.com")
      return new Response("not found", { status: 404 });
    if (init.headers?.Authorization !== "Bearer dodo_test_fake")
      return Response.json({ message: "bad key" }, { status: 401 });
    if (url.pathname === "/checkouts" && init.method === "POST") {
      const body = JSON.parse(String(init.body));
      lastCheckout = body;
      const id = `sub_fake_${next}`;
      const customerId = body.customer?.customer_id ?? `cus_fake_${next}`;
      next += 1;
      // Like the real products: weekly has a 7-day paid trial, which
      // trial_period_days on the checkout replaces (0 turns it off).
      const weekly =
        body.product_cart?.[0]?.product_id === config.productIds.weekly;
      const trialDays =
        body.subscription_data?.trial_period_days ?? (weekly ? 7 : 0);
      subscriptions.set(id, {
        subscription_id: id,
        status: "active",
        product_id: body.product_cart?.[0]?.product_id,
        customer: { customer_id: customerId, email: body.customer?.email },
        metadata: body.metadata,
        // A trial puts the first full charge at its end (like Dodo).
        next_billing_date: new Date(
          Date.now() + (trialDays || (weekly ? 7 : 30)) * 86400000,
        ).toISOString(),
        cancel_at_next_billing_date: false,
      });
      return Response.json({
        session_id: `cks_${id}`,
        checkout_url: `${origin}/pricing?fake_checkout=${id}`,
      });
    }
    const sub = url.pathname.match(/^\/subscriptions\/([^/]+)$/);
    if (sub && (init.method ?? "GET") === "GET") {
      const found = subscriptions.get(decodeURIComponent(sub[1]));
      return found
        ? Response.json(found)
        : Response.json({ message: "not found" }, { status: 404 });
    }
    if (sub && init.method === "PATCH") {
      const found = subscriptions.get(decodeURIComponent(sub[1]));
      if (!found)
        return Response.json({ message: "not found" }, { status: 404 });
      const body = JSON.parse(String(init.body ?? "{}"));
      if (typeof body.cancel_at_next_billing_date === "boolean")
        found.cancel_at_next_billing_date = body.cancel_at_next_billing_date;
      // Like Dodo's answer, without metadata.
      const { metadata: _omit, ...rest } = found;
      return Response.json(rest);
    }
    if (/^\/customers\/[^/]+\/customer-portal\/session$/.test(url.pathname))
      return Response.json({
        link: `${origin}/profile?fake_portal=1#plan`,
      });
    return new Response("not found", { status: 404 });
  }
  /**
   * Test-only control (scripts/dev.mjs /__fake-dodo/…): change a stored
   * subscription, e.g. to a failed renewal, and read the last checkout.
   */
  const control = {
    update(id, changes) {
      const found = subscriptions.get(id);
      if (!found) return null;
      Object.assign(found, changes);
      return found;
    },
    lastCheckout: () => lastCheckout,
  };
  return { config, fetch: fetchFake, control };
}
