/**
 * Premium is one plan: $19 a month (Durga, 22 Dec 2026). The weekly and
 * 3-month plans and the lower first payment are gone. The price is USD and
 * includes tax; Dodo's Adaptive Currency shows India its price in INR (with
 * UPI) at checkout.
 *
 * The amount charged is the one on the Dodo product
 * (DODO_PAYMENTS_PRODUCT_ID), so that product must cost the same as PREMIUM.
 *
 * Shared by the server and the screens.
 */
export const PLAN_IDS = ["monthly"] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export const PREMIUM_PLAN_ID: PlanId = "monthly";

export const PREMIUM = {
  /** Price of each payment, USD. */
  usd: 19,
  /** After the price: "$19 a month". */
  per: "a month",
} as const;

/** "$19" */
export const PREMIUM_PRICE = `$${PREMIUM.usd}`;
/** "$19 a month" */
export const PREMIUM_PRICE_TEXT = `${PREMIUM_PRICE} ${PREMIUM.per}`;

/** Free days before the first charge, once per account (Durga, 23 Dec 2026). */
export const PREMIUM_TRIAL_DAYS = 7;
/** "free for 7 days, then $19 a month" */
export const PREMIUM_TRIAL_TEXT = `free for ${PREMIUM_TRIAL_DAYS} days, then ${PREMIUM_PRICE_TEXT}`;

export function isPlanId(value: unknown): value is PlanId {
  return (
    typeof value === "string" && (PLAN_IDS as readonly string[]).includes(value)
  );
}
