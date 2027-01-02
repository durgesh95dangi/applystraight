// Premium payments through Dodo Payments (hosted checkout + signed webhooks).
//
// Switching from test to live mode is configuration only: set
// DODO_PAYMENTS_MODE=live and the live API key, webhook secret and the two
// product ids. Subscriptions are stored per mode, so test purchases never count as
// Premium in live mode. Without the settings, payments are off and the
// pricing page says checkout is coming soon.
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Pool } from "pg";
import type { AuthenticatedUser } from "../authorization.ts";
import {
  DEFAULT_PLAN_ID,
  FREE_TRIAL_DAYS,
  FREE_TRIAL_ENDED_AT,
  isPlanId,
  PLAN_IDS,
  PREMIUM_PLANS,
  WEEKLY_INTRO_ENDED_AT,
  WEEKLY_INTRO_ON,
  type PlanId,
} from "../../src/shared/premium-plans.ts";
import { FREE_TRIAL_ON } from "../../src/shared/paywall.ts";
import { trialDaysFor } from "../customer/trial-days.ts";

export type BillingMode = "test" | "live";

export type BillingConfig = {
  mode: BillingMode;
  apiKey: string;
  webhookSecret: string;
  /** Each plan's Dodo product (DODO_PAYMENTS_PRODUCT_ID_MONTHLY, _WEEKLY). */
  productIds: Record<PlanId, string>;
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

/**
 * Accounts from before FREE_TRIAL_ENDED_AT have a free trial from sign-up,
 * without a card (Durga, 26, 29 and 30 Dec 2026). Accounts created before this
 * moment were promised 14 days (19 Dec 2026) and get no fewer.
 */
export const OLD_TRIAL_DAYS = 14;
export const OLD_TRIAL_CUTOFF = new Date("2026-12-21T13:00:00Z");

/**
 * Payment methods offered at checkout (21 Dec 2026). Dodo shows each one only
 * where it works: UPI (`upi_intent`, with UPI Autopay for the renewals)
 * appears when the buyer's billing country is India and the price is shown in
 * INR, which needs "Adaptive Currency" turned on in the Dodo dashboard.
 * Cards stay as the fallback everywhere.
 */
export const CHECKOUT_PAYMENT_METHODS = [
  "credit",
  "debit",
  "upi_intent",
  "apple_pay",
  "google_pay",
] as const;

/**
 * Ceiling of the RBI e-mandate for Indian cards, in paise. Dodo's default is
 * ₹15,000, which the buyer sees as the most we may charge; ₹3,000 covers
 * every plan in INR with room for currency moves. UPI Autopay ignores it.
 */
export const INR_MANDATE_CEILING_PAISE = 300_000;

/** Statuses where the last renewal did not go through. */
const PAYMENT_PROBLEM = new Set(["on_hold", "past_due"]);

/**
 * Statuses of a subscription that never started. Dodo uses "failed" only when
 * a subscription could not be created (a declined first payment, a refused
 * mandate); a failed renewal is on_hold or past_due.
 */
const NEVER_STARTED = ["failed", "pending"];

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
 * Reads the DODO_PAYMENTS_* settings. Returns null (payments off) when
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
    "DODO_PAYMENTS_PRODUCT_ID_MONTHLY",
    "DODO_PAYMENTS_PRODUCT_ID_WEEKLY",
  ] as const;
  const values = names.map((name) => read(name)?.trim());
  const set = values.filter((value) => !isPlaceholder(value));
  // The mode alone (e.g. a copied .env.example) does not turn payments on.
  if (values.slice(1).every(isPlaceholder)) return null;
  if (set.length !== names.length)
    throw new Error(
      `Set all of ${names.join(", ")} to turn on payments, or none of them. Missing: ${names.filter((_, i) => isPlaceholder(values[i])).join(", ")}.`,
    );
  const [mode, apiKey, webhookSecret, monthly, weekly] = values as string[];
  if (mode !== "test" && mode !== "live")
    throw new Error('DODO_PAYMENTS_MODE must be "test" or "live".');
  if (!/^whsec_[A-Za-z0-9+/=]+$/.test(webhookSecret))
    throw new Error(
      "DODO_PAYMENTS_WEBHOOK_SECRET must be the whsec_… signing secret from Dodo's Webhooks page.",
    );
  // One product for both plans would charge one price for two.
  if (monthly === weekly)
    throw new Error(
      "DODO_PAYMENTS_PRODUCT_ID_MONTHLY and DODO_PAYMENTS_PRODUCT_ID_WEEKLY must be two different products.",
    );
  return { mode, apiKey, webhookSecret, productIds: { monthly, weekly } };
}

/** The plans this configuration can sell. */
export function offeredPlans(config: BillingConfig | null): PlanId[] {
  return config ? [...PLAN_IDS] : [];
}

/** The plan a Dodo product is, or null: not ours, so it never gives Premium. */
export function planOfProduct(
  config: BillingConfig,
  productId: string | null,
): PlanId | null {
  return PLAN_IDS.find((id) => config.productIds[id] === productId) ?? null;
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
  provider_subscription_id: string | null;
  product_id: string | null;
  created_at: Date;
  /** When the account's first plan started; null: none ever did. */
  started_at: Date | null;
};

/** Two-letter country from the CDN (Cloudflare), if the request came that way. */
function countryHint(request: Request) {
  const value = (request.headers.get("cf-ipcountry") ?? "").toUpperCase();
  return /^[A-Z]{2}$/.test(value) && value !== "XX" ? value : null;
}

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

  /**
   * `row`: the account's subscription to one of our two plans, or null. A
   * record of any other product counts as no plan: no Premium, nothing to
   * manage. `intro`: the $1 first week is on sale (WEEKLY_INTRO_ON) and no
   * plan ever started. A first checkout that failed leaves it open; a plan
   * that ran closes it, also after a later checkout fails and overwrites the
   * status.
   */
  async function currentPlan(userId: string): Promise<{
    row: (SubscriptionRow & { plan: PlanId }) | null;
    intro: boolean;
  }> {
    if (!config) return { row: null, intro: WEEKLY_INTRO_ON };
    const row = await withCustomer(userId, async (client) => {
      const { rows } = await client.query<SubscriptionRow>(
        `select status, current_period_end, cancel_at_period_end, provider_customer_id,
                provider_subscription_id, product_id, created_at, started_at
           from public.customer_subscriptions where user_id = $1 and mode = $2`,
        [userId, config.mode],
      );
      return rows[0] ?? null;
    });
    const plan = row && planOfProduct(config, row.product_id);
    return {
      row: row && plan ? { ...row, plan } : null,
      intro:
        WEEKLY_INTRO_ON &&
        (!row ||
          (row.started_at === null && NEVER_STARTED.includes(row.status))),
    };
  }

  /**
   * The free trial of an account from before FREE_TRIAL_ENDED_AT:
   * the days set on /admin/settings (customer/trial-days.ts), counted from
   * sign-up, and at least 14 for accounts from before OLD_TRIAL_CUTOFF. Newer
   * accounts have none once an end is set. Returns when it ends, or null
   * once it has. It isn't a Dodo trial and nothing is charged at the end. Only
   * while payments are on.
   */
  async function trialEndsAt(userId: string) {
    if (!config) return null;
    const { rows } = await pool.query<{ created_at: Date }>(
      `select "createdAt" created_at from directapply_auth."user" where id = $1`,
      [userId],
    );
    if (!rows[0]) return null;
    const created = rows[0].created_at.getTime();
    if (created >= FREE_TRIAL_ENDED_AT.getTime()) return null;
    const days = Math.max(
      created < OLD_TRIAL_CUTOFF.getTime() ? OLD_TRIAL_DAYS : 0,
      FREE_TRIAL_ON
        ? await trialDaysFor(pool, rows[0].created_at)
        : FREE_TRIAL_DAYS,
    );
    const ends = new Date(created + days * 86_400_000);
    return ends.getTime() > Date.now() ? ends : null;
  }

  async function summary(user: AuthenticatedUser) {
    const { row, intro: introAvailable } = await currentPlan(user.id);
    const premium = row
      ? hasPremium(row.status, row.current_period_end)
      : false;
    const trialEnd = premium ? null : await trialEndsAt(user.id);
    // The $1 week, before the first full charge: only that week's billing
    // date is within a day of the intro's length from the first start. A plan
    // started after the offer ended paid the full price.
    const intro = row ? PREMIUM_PLANS[row.plan].intro : null;
    const started = (row?.started_at ?? row?.created_at)?.getTime() ?? 0;
    const firstPeriod = Boolean(
      premium &&
      intro &&
      row?.status === "active" &&
      row.current_period_end &&
      (!WEEKLY_INTRO_ENDED_AT || started < WEEKLY_INTRO_ENDED_AT.getTime()) &&
      row.current_period_end.getTime() - started <=
        (intro.days + 1) * 86_400_000,
    );
    return {
      enabled: Boolean(config),
      mode: config?.mode ?? null,
      plan: premium ? "premium" : "free",
      trial_ends_at: trialEnd?.toISOString() ?? null,
      // The weekly plan's first week is $1 (never while the offer is off).
      intro_available: introAvailable,
      // The plans checkout can sell.
      plans: offeredPlans(config),
      subscription: row
        ? {
            status: row.status,
            plan: row.plan,
            current_period_end: row.current_period_end?.toISOString() ?? null,
            cancel_at_period_end: row.cancel_at_period_end,
            first_period: firstPeriod,
            can_manage: Boolean(row.provider_customer_id),
            // Cancel or keep from inside the app (Settings → Your plan).
            can_cancel:
              premium &&
              row.status === "active" &&
              !row.cancel_at_period_end &&
              Boolean(row.provider_subscription_id),
            can_resume:
              premium &&
              row.status === "active" &&
              row.cancel_at_period_end &&
              Boolean(row.provider_subscription_id),
            // The last renewal failed: update the card or UPI in billing.
            payment_problem: PAYMENT_PROBLEM.has(row.status),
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
    // Only our two plans are saved. Another product never starts a record;
    // it only updates the record of the same subscription (its product was
    // changed in Dodo), which then stops giving Premium.
    const ours = planOfProduct(config, sub.product_id ?? null) !== null;
    if (!ours)
      log("billing.webhook_other_product", {
        subscription: sub.subscription_id,
      });
    await withCustomer(userId, async (client) => {
      // Skip when the user no longer exists (account removed).
      const exists = await client.query(
        `select 1 from directapply_auth."user" where id = $1`,
        [userId],
      );
      if (!exists.rowCount) return;
      if (!ours) {
        const known = await client.query(
          `select 1 from public.customer_subscriptions
            where user_id = $1 and mode = $2 and provider_subscription_id = $3`,
          [userId, config.mode, sub.subscription_id],
        );
        if (!known.rowCount) return;
      }
      // Older deliveries never overwrite newer state.
      await client.query(
        `insert into public.customer_subscriptions as s
           (user_id, mode, provider_customer_id, provider_subscription_id, product_id,
            status, current_period_end, cancel_at_period_end, last_event_at, started_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9,
                 case when $6 = any($10::text[]) then null else now() end)
         on conflict (user_id, mode) do update set
           provider_customer_id = coalesce(excluded.provider_customer_id, s.provider_customer_id),
           provider_subscription_id = excluded.provider_subscription_id,
           product_id = excluded.product_id,
           status = excluded.status,
           current_period_end = excluded.current_period_end,
           cancel_at_period_end = excluded.cancel_at_period_end,
           last_event_at = excluded.last_event_at,
           -- Set once, at the first start. A record written without it that
           -- did start counts from when it was made.
           started_at = coalesce(
             s.started_at,
             case when s.status = any($10::text[]) then null else s.created_at end,
             excluded.started_at),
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
          NEVER_STARTED,
        ],
      );
    });
    return ours ? "saved" : "other_product";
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
      (type.startsWith("subscription.") ||
        type === "payment.succeeded" ||
        type === "payment.failed")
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

  async function checkout(
    user: AuthenticatedUser,
    request: Request,
  ): Promise<Response> {
    if (!config)
      throw new BillingError(
        503,
        "Premium checkout is not open yet.",
        "BILLING_OFF",
      );
    const { row, intro } = await currentPlan(user.id);
    if (row && hasPremium(row.status, row.current_period_end))
      throw new BillingError(
        409,
        "You already have Premium.",
        "ALREADY_PREMIUM",
      );
    // A plan whose renewal failed is fixed by updating the payment method,
    // not by buying a second plan (that would charge twice).
    if (row?.provider_customer_id && row.status === "on_hold")
      throw new BillingError(
        409,
        "Your last payment didn't go through. Open Manage billing to update your card or UPI, and Premium turns back on.",
        "PAYMENT_PROBLEM",
      );
    // {"plan": "monthly"} or {"plan": "weekly"}; without one, the plan picked
    // first on the pricing page. A plan we don't sell gets an error, not a
    // different price.
    let body: { plan?: unknown } = {};
    const text = await request.text();
    if (text.length > 1024)
      throw new BillingError(413, "Too large.", "BAD_REQUEST");
    if (text) {
      try {
        body = JSON.parse(text) ?? {};
      } catch {
        throw new BillingError(400, "Invalid JSON.", "BAD_REQUEST");
      }
    }
    const plan = body.plan ?? DEFAULT_PLAN_ID;
    if (!isPlanId(plan))
      throw new BillingError(
        400,
        "We don't sell this plan. Reload the page to see the current plans.",
        "UNKNOWN_PLAN",
      );
    const country = countryHint(request);
    const session = await dodo<{
      session_id: string;
      checkout_url: string | null;
    }>("/checkouts", {
      method: "POST",
      body: JSON.stringify({
        product_cart: [{ product_id: config.productIds[plan], quantity: 1 }],
        customer: row?.provider_customer_id
          ? { customer_id: row.provider_customer_id }
          : { email: user.email, name: user.name || user.email },
        // Where the buyer seems to be, so the price opens in their currency
        // (INR shows UPI). They can change the country on the checkout page.
        ...(country ? { billing_address: { country } } : {}),
        // The $1 first week is a paid trial set on the weekly product. While
        // it is sold, an account that never had a plan sends nothing, so the
        // product's own days and amount apply. Everything else sends 0, which
        // turns off any trial on the product: the full price from today.
        ...(intro && PREMIUM_PLANS[plan].intro
          ? {}
          : { subscription_data: { trial_period_days: 0 } }),
        allowed_payment_method_types: CHECKOUT_PAYMENT_METHODS,
        mandate_min_amount_inr_paise: INR_MANDATE_CEILING_PAISE,
        show_saved_payment_methods: true,
        // The jobs home, which says that Premium is on (PaymentReturn.tsx).
        return_url: `${origin}/explore?billing=done`,
        cancel_url: `${origin}/pricing`,
        metadata: { user_id: user.id, mode: config.mode, plan },
      }),
    });
    if (!session.checkout_url)
      throw new BillingError(
        502,
        "The payment service did not return a checkout page.",
        "BILLING_PROVIDER_ERROR",
      );
    log("billing.checkout_started", { mode: config.mode, plan });
    return Response.json({ checkout_url: session.checkout_url });
  }

  async function portal(user: AuthenticatedUser): Promise<Response> {
    const { row } = await currentPlan(user.id);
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

  /**
   * Cancel at the end of the paid period, or keep a plan whose cancellation
   * is scheduled. Premium stays on until the period ends either way; Dodo
   * also sends a webhook, which finds the same state.
   */
  async function setCancelAtPeriodEnd(
    user: AuthenticatedUser,
    cancel: boolean,
  ): Promise<Response> {
    const { row } = await currentPlan(user.id);
    if (
      !row?.provider_subscription_id ||
      !hasPremium(row.status, row.current_period_end) ||
      row.status !== "active"
    )
      throw new BillingError(
        404,
        "There is no active Premium plan to change.",
        "NO_SUBSCRIPTION",
      );
    if (row.cancel_at_period_end !== cancel) {
      const sub = await dodo<DodoSubscription>(
        `/subscriptions/${encodeURIComponent(row.provider_subscription_id)}`,
        {
          method: "PATCH",
          body: JSON.stringify(
            cancel
              ? {
                  cancel_at_next_billing_date: true,
                  cancel_reason: "cancelled_by_customer",
                }
              : { cancel_at_next_billing_date: false },
          ),
        },
      );
      // The PATCH answer may omit our metadata or the product; keep both.
      await saveSubscription(
        {
          ...sub,
          subscription_id: sub.subscription_id ?? row.provider_subscription_id,
          product_id: sub.product_id ?? row.product_id,
          metadata: { ...(sub.metadata ?? {}), user_id: user.id },
        },
        new Date(),
      );
    }
    log(cancel ? "billing.cancel_scheduled" : "billing.cancel_undone", {
      mode: config?.mode,
    });
    return Response.json(await summary(user), {
      headers: { "Cache-Control": "no-store" },
    });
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
        return await checkout(user, request);
      if (path === "/api/customer/billing/portal" && request.method === "POST")
        return await portal(user);
      if (path === "/api/customer/billing/cancel" && request.method === "POST")
        return await setCancelAtPeriodEnd(user, true);
      if (path === "/api/customer/billing/resume" && request.method === "POST")
        return await setCancelAtPeriodEnd(user, false);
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
   * Gets the apply links: Premium, a running free trial, admins, or everyone
   * while payments are off. Guests and Free accounts see every job without
   * its link (server/customer/premium-access.ts).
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
    plans: offeredPlans(config),
    customerRoute,
    webhook,
    hasFullAccess,
  };
}
