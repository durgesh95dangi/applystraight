// Premium payments through Dodo Payments (hosted checkout + signed webhooks).
//
// Switching from test to live mode is configuration only: set
// DODO_PAYMENTS_MODE=live and the live API key, webhook secret and product
// id. Subscriptions are stored per mode, so test purchases never count as
// Premium in live mode. Without the four settings, payments are off and the
// pricing page says checkout is coming soon.
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Pool } from "pg";
import type { AuthenticatedUser } from "../authorization.ts";

export type BillingMode = "test" | "live";

export type BillingConfig = {
  mode: BillingMode;
  apiKey: string;
  webhookSecret: string;
  productId: string;
};

export type BillingOptions = {
  config: BillingConfig | null;
  /** Replaces fetch for calls to Dodo (automated tests only). */
  fetch?: typeof fetch;
};

export const DODO_BASE_URL: Record<BillingMode, string> = {
  test: "https://test.dodopayments.com",
  live: "https://live.dodopayments.com",
};

/** Free trial length from sign-up; no card asked. */
export const FREE_TRIAL_DAYS = 14;

/** Seconds a webhook timestamp may differ from now (Standard Webhooks). */
export const WEBHOOK_TOLERANCE_SECONDS = 300;

const SUBSCRIPTION_STATUSES = new Set([
  "pending",
  "active",
  "on_hold",
  "paused",
  "cancelled",
  "failed",
  "expired",
  "past_due",
]);

/** Statuses that give Premium. A cancelled plan keeps it until period end. */
function hasPremium(status: string, periodEnd: Date | null) {
  if (status === "active") return true;
  if (status === "cancelled" || status === "past_due")
    return periodEnd !== null && periodEnd.getTime() > Date.now();
  return false;
}

function isPlaceholder(value: string | undefined) {
  return !value || /^(?:YOUR_|CHANGE_ME|REPLACE_)|<your/i.test(value);
}

/**
 * Reads the four DODO_PAYMENTS_* settings. Returns null (payments off) when
 * none are set, and throws when only some are, so a half-finished setup
 * never reaches customers.
 */
export function billingConfiguration(
  read: (name: string) => string | undefined,
): BillingConfig | null {
  const names = [
    "DODO_PAYMENTS_MODE",
    "DODO_PAYMENTS_API_KEY",
    "DODO_PAYMENTS_WEBHOOK_SECRET",
    "DODO_PAYMENTS_PRODUCT_ID",
  ] as const;
  const values = names.map((name) => read(name)?.trim());
  const set = values.filter((value) => !isPlaceholder(value));
  // The mode alone (e.g. a copied .env.example) does not turn payments on.
  if (values.slice(1).every(isPlaceholder)) return null;
  if (set.length !== names.length)
    throw new Error(
      `Set all of ${names.join(", ")} to turn on payments, or none of them.`,
    );
  const [mode, apiKey, webhookSecret, productId] = values as string[];
  if (mode !== "test" && mode !== "live")
    throw new Error('DODO_PAYMENTS_MODE must be "test" or "live".');
  if (!/^whsec_[A-Za-z0-9+/=]+$/.test(webhookSecret))
    throw new Error(
      "DODO_PAYMENTS_WEBHOOK_SECRET must be the whsec_… signing secret from Dodo's Webhooks page.",
    );
  return { mode, apiKey, webhookSecret, productId };
}

/**
 * Standard Webhooks signature check: HMAC-SHA256 over "id.timestamp.body"
 * with the base64 key after "whsec_"; the header holds space-separated
 * "v1,<base64>" entries.
 */
export function verifyWebhookSignature(
  secret: string,
  headers: { id: string; timestamp: string; signature: string },
  body: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  if (!headers.id || !headers.timestamp || !headers.signature) return false;
  if (!/^\d{1,12}$/.test(headers.timestamp)) return false;
  if (
    Math.abs(nowSeconds - Number(headers.timestamp)) > WEBHOOK_TOLERANCE_SECONDS
  )
    return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key)
    .update(`${headers.id}.${headers.timestamp}.${body}`)
    .digest();
  return headers.signature.split(" ").some((entry) => {
    const [version, value] = entry.split(",", 2);
    if (version !== "v1" || !value) return false;
    const given = Buffer.from(value, "base64");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

class BillingError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, message: string, code: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

type DodoSubscription = {
  subscription_id: string;
  status: string;
  product_id?: string | null;
  customer?: { customer_id?: string | null } | null;
  metadata?: Record<string, unknown> | null;
  next_billing_date?: string | null;
  cancel_at_next_billing_date?: boolean | null;
};

type SubscriptionRow = {
  status: string;
  current_period_end: Date | null;
  cancel_at_period_end: boolean;
  provider_customer_id: string | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createBillingService(
  pool: Pool,
  origin: string,
  options: BillingOptions,
  log: (event: string, fields?: Record<string, unknown>) => void = () => {},
) {
  const config = options.config;
  const doFetch = options.fetch ?? fetch;

  async function dodo<T>(path: string, init: RequestInit = {}): Promise<T> {
    if (!config)
      throw new BillingError(503, "Payments are off.", "BILLING_OFF");
    const response = await doFetch(DODO_BASE_URL[config.mode] + path, {
      ...init,
      signal: AbortSignal.timeout(15000),
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
    });
    const text = await response.text();
    if (!response.ok) {
      // Never log the key; the status and Dodo's message are enough.
      log("billing.dodo_error", {
        path: path.replace(/\/(sub|cus)_[^/]+/g, "/$1_…"),
        status: response.status,
        message: text.slice(0, 300),
      });
      throw new BillingError(
        502,
        "The payment service did not respond. Please try again in a minute.",
        "BILLING_PROVIDER_ERROR",
      );
    }
    return (text ? JSON.parse(text) : {}) as T;
  }

  async function withCustomer<T>(
    userId: string,
    fn: (client: import("pg").PoolClient) => Promise<T>,
  ) {
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query(
        "select set_config('directapply.customer_id', $1, true)",
        [userId],
      );
      const value = await fn(client);
      await client.query("commit");
      return value;
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }

  async function currentRow(userId: string) {
    if (!config) return null;
    return withCustomer(userId, async (client) => {
      const { rows } = await client.query<SubscriptionRow>(
        `select status, current_period_end, cancel_at_period_end, provider_customer_id
           from public.customer_subscriptions where user_id = $1 and mode = $2`,
        [userId, config.mode],
      );
      return rows[0] ?? null;
    });
  }

  /**
   * Free trial (Durga, 19 Dec 2026): everything open for 14 days from sign-up,
   * no card. Returns when it ends, or null once it has ended. Only while
   * payments are on; with payments off nothing is locked anyway.
   */
  async function trialEndsAt(userId: string) {
    if (!config) return null;
    const { rows } = await pool.query<{ created_at: Date }>(
      `select "createdAt" created_at from directapply_auth."user" where id = $1`,
      [userId],
    );
    if (!rows[0]) return null;
    const ends = new Date(
      rows[0].created_at.getTime() + FREE_TRIAL_DAYS * 86_400_000,
    );
    return ends.getTime() > Date.now() ? ends : null;
  }

  async function summary(user: AuthenticatedUser) {
    const row = await currentRow(user.id);
    const premium = row
      ? hasPremium(row.status, row.current_period_end)
      : false;
    const trialEnd = premium ? null : await trialEndsAt(user.id);
    return {
      enabled: Boolean(config),
      mode: config?.mode ?? null,
      plan: premium ? "premium" : "free",
      trial_days: FREE_TRIAL_DAYS,
      trial_ends_at: trialEnd?.toISOString() ?? null,
      subscription: row
        ? {
            status: row.status,
            current_period_end: row.current_period_end?.toISOString() ?? null,
            cancel_at_period_end: row.cancel_at_period_end,
            can_manage: Boolean(row.provider_customer_id),
          }
        : null,
    };
  }

  async function saveSubscription(sub: DodoSubscription, eventAt: Date) {
    if (!config) return "ignored";
    const userId = sub.metadata?.user_id;
    if (typeof userId !== "string" || !UUID.test(userId)) {
      log("billing.webhook_no_user", { subscription: sub.subscription_id });
      return "ignored";
    }
    if (sub.metadata?.mode && sub.metadata.mode !== config.mode) {
      return "ignored";
    }
    if (!SUBSCRIPTION_STATUSES.has(sub.status)) {
      log("billing.webhook_unknown_status", { status: sub.status });
      return "ignored";
    }
    const periodEnd =
      sub.next_billing_date && !Number.isNaN(Date.parse(sub.next_billing_date))
        ? new Date(sub.next_billing_date)
        : null;
    await withCustomer(userId, async (client) => {
      // Skip when the user no longer exists (account removed).
      const exists = await client.query(
        `select 1 from directapply_auth."user" where id = $1`,
        [userId],
      );
      if (!exists.rowCount) return;
      // Older deliveries never overwrite newer state.
      await client.query(
        `insert into public.customer_subscriptions as s
           (user_id, mode, provider_customer_id, provider_subscription_id, product_id,
            status, current_period_end, cancel_at_period_end, last_event_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         on conflict (user_id, mode) do update set
           provider_customer_id = coalesce(excluded.provider_customer_id, s.provider_customer_id),
           provider_subscription_id = excluded.provider_subscription_id,
           product_id = excluded.product_id,
           status = excluded.status,
           current_period_end = excluded.current_period_end,
           cancel_at_period_end = excluded.cancel_at_period_end,
           last_event_at = excluded.last_event_at,
           updated_at = now()
         where s.last_event_at is null or s.last_event_at <= excluded.last_event_at`,
        [
          userId,
          config.mode,
          sub.customer?.customer_id ?? null,
          sub.subscription_id,
          sub.product_id ?? null,
          sub.status,
          periodEnd,
          Boolean(sub.cancel_at_next_billing_date),
          eventAt,
        ],
      );
    });
    return "saved";
  }

  async function webhook(request: Request): Promise<Response> {
    if (!config)
      return Response.json({ error: "Payments are off." }, { status: 404 });
    const body = await request.text();
    if (body.length > 256 * 1024)
      return Response.json({ error: "Too large." }, { status: 413 });
    const headers = {
      id: request.headers.get("webhook-id") ?? "",
      timestamp: request.headers.get("webhook-timestamp") ?? "",
      signature: request.headers.get("webhook-signature") ?? "",
    };
    if (!verifyWebhookSignature(config.webhookSecret, headers, body)) {
      log("billing.webhook_bad_signature", {});
      return Response.json({ error: "Invalid signature." }, { status: 401 });
    }
    let event: { type?: unknown; timestamp?: unknown; data?: unknown };
    try {
      event = JSON.parse(body);
    } catch {
      return Response.json({ error: "Invalid JSON." }, { status: 400 });
    }
    const type = typeof event.type === "string" ? event.type.slice(0, 100) : "";
    const first = await pool.query(
      `insert into public.billing_webhook_events (webhook_id, mode, event_type)
       values ($1, $2, $3) on conflict (webhook_id) do nothing`,
      [headers.id.slice(0, 200), config.mode, type],
    );
    if (!first.rowCount)
      return Response.json({ received: true, duplicate: true });

    const data = (event.data ?? {}) as { subscription_id?: unknown };
    const subscriptionId =
      typeof data.subscription_id === "string" ? data.subscription_id : null;
    let result = "ignored";
    if (
      subscriptionId &&
      (type.startsWith("subscription.") || type === "payment.succeeded")
    ) {
      try {
        // Read the latest state from Dodo rather than trusting delivery order.
        const sub = await dodo<DodoSubscription>(
          `/subscriptions/${encodeURIComponent(subscriptionId)}`,
        );
        const eventAt =
          typeof event.timestamp === "string" &&
          !Number.isNaN(Date.parse(event.timestamp))
            ? new Date(event.timestamp)
            : new Date();
        result = await saveSubscription(sub, eventAt);
      } catch (error) {
        // Let Dodo retry this delivery later.
        await pool.query(
          "delete from public.billing_webhook_events where webhook_id = $1",
          [headers.id.slice(0, 200)],
        );
        if (error instanceof BillingError)
          return Response.json(
            { error: "Could not read the subscription; retry later." },
            { status: 502 },
          );
        throw error;
      }
    }
    log("billing.webhook", { type, result });
    return Response.json({ received: true });
  }

  async function checkout(user: AuthenticatedUser): Promise<Response> {
    if (!config)
      throw new BillingError(
        503,
        "Premium checkout is not open yet.",
        "BILLING_OFF",
      );
    const row = await currentRow(user.id);
    if (row && hasPremium(row.status, row.current_period_end))
      throw new BillingError(
        409,
        "You already have Premium.",
        "ALREADY_PREMIUM",
      );
    const session = await dodo<{
      session_id: string;
      checkout_url: string | null;
    }>("/checkouts", {
      method: "POST",
      body: JSON.stringify({
        product_cart: [{ product_id: config.productId, quantity: 1 }],
        customer: row?.provider_customer_id
          ? { customer_id: row.provider_customer_id }
          : { email: user.email, name: user.name || user.email },
        return_url: `${origin}/profile?billing=done#plan`,
        cancel_url: `${origin}/pricing`,
        metadata: { user_id: user.id, mode: config.mode },
      }),
    });
    if (!session.checkout_url)
      throw new BillingError(
        502,
        "The payment service did not return a checkout page.",
        "BILLING_PROVIDER_ERROR",
      );
    log("billing.checkout_started", { mode: config.mode });
    return Response.json({ checkout_url: session.checkout_url });
  }

  async function portal(user: AuthenticatedUser): Promise<Response> {
    const row = await currentRow(user.id);
    if (!row?.provider_customer_id)
      throw new BillingError(
        404,
        "There is no subscription to manage yet.",
        "NO_SUBSCRIPTION",
      );
    const params = new URLSearchParams({
      return_url: `${origin}/profile#plan`,
    });
    const res = await dodo<{ link?: string }>(
      `/customers/${encodeURIComponent(row.provider_customer_id)}/customer-portal/session?${params}`,
      { method: "POST" },
    );
    if (!res.link)
      throw new BillingError(
        502,
        "The payment service did not return a billing page.",
        "BILLING_PROVIDER_ERROR",
      );
    return Response.json({ link: res.link });
  }

  /** /api/customer/billing, /checkout and /portal (signed-in customers). */
  async function customerRoute(
    request: Request,
    path: string,
    user: AuthenticatedUser,
  ): Promise<Response> {
    try {
      if (path === "/api/customer/billing" && request.method === "GET")
        return Response.json(await summary(user), {
          headers: { "Cache-Control": "no-store" },
        });
      if (
        path === "/api/customer/billing/checkout" &&
        request.method === "POST"
      )
        return await checkout(user);
      if (path === "/api/customer/billing/portal" && request.method === "POST")
        return await portal(user);
      return Response.json({ error: "Unknown billing route" }, { status: 404 });
    } catch (error) {
      if (error instanceof BillingError)
        return Response.json(
          { error: error.message, code: error.code },
          { status: error.status },
        );
      throw error;
    }
  }

  /**
   * Sees the company and apply link of every job: Premium, a running free
   * trial, admins, or everyone while payments are off. Guests and Free
   * accounts after the trial do not (server/customer/premium-access.ts).
   */
  async function hasFullAccess(user: AuthenticatedUser | null) {
    if (!config) return true;
    if (!user) return false;
    if (user.role === "admin") return true;
    const current = await summary(user);
    return current.plan === "premium" || current.trial_ends_at !== null;
  }

  return {
    enabled: Boolean(config),
    mode: config?.mode ?? null,
    customerRoute,
    webhook,
    hasFullAccess,
  };
}
