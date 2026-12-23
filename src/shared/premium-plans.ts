/**
 * Premium is sold as two plans (Durga, 23 Dec 2026):
 *   - monthly: $14.99 a month, picked first
 *   - weekly: $1 for the first week, then $5 a week
 * The $1 week is for an account's first plan only. Prices are USD and include
 * tax; Dodo's Adaptive Currency shows India its price in INR (with UPI) at
 * checkout.
 *
 * The amount charged is the one on each plan's Dodo product
 * (DODO_PAYMENTS_PRODUCT_ID_MONTHLY and _WEEKLY). The $1 week is a paid trial
 * set on the weekly product: 7 days, trial amount $1. Those products must
 * match the numbers here.
 *
 * Changing a price: edit PREMIUM_PLANS. Every page, llms.txt and the search
 * texts read from it, except the homepage, which has the prices as plain text
 * in marketing-site/index.html, in four places:
 *   1. the FAQPage JSON-LD in <head>, "Is it free?"
 *   2. the pricing section: heading, intro line and the Premium card
 *   3. the line under the Premium card's button (the weekly plan)
 *   4. the visible FAQ answer "Is it free?" (same words as 1)
 * tests/seo-pages.spec.ts fails when the homepage and these numbers differ.
 *
 * Shared by the server and the screens.
 */
/** In the order they are shown; the first one is picked at the start. */
export const PLAN_IDS = ["monthly", "weekly"] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export const DEFAULT_PLAN_ID: PlanId = PLAN_IDS[0];

type Plan = {
  name: string;
  /** Price of each payment, USD. */
  usd: number;
  /** One paid period: "$5 a week", "every week". */
  period: "week" | "month";
  /** Lower first payment, for an account's first plan only. */
  intro: { usd: number; days: number } | null;
};

export const PREMIUM_PLANS: Record<PlanId, Plan> = {
  monthly: { name: "Monthly", usd: 14.99, period: "month", intro: null },
  weekly: {
    name: "Weekly",
    usd: 5,
    period: "week",
    intro: { usd: 1, days: 7 },
  },
};

/** 14.99 gives "$14.99", 5 gives "$5" */
export function money(usd: number) {
  return `$${Number.isInteger(usd) ? usd : usd.toFixed(2)}`;
}

/** "$14.99 a month" */
export function planPriceText(plan: PlanId) {
  const { usd, period } = PREMIUM_PLANS[plan];
  return `${money(usd)} a ${period}`;
}

/** What is paid today: the first payment is lower on an account's first plan. */
export function firstPayment(plan: PlanId, introAvailable: boolean) {
  const { usd, intro } = PREMIUM_PLANS[plan];
  return introAvailable && intro ? intro.usd : usd;
}

/** "$1 for the first week, then $5 a week", or just "$5 a week" */
export function planOfferText(plan: PlanId, introAvailable: boolean) {
  const { period, intro } = PREMIUM_PLANS[plan];
  return introAvailable && intro
    ? `${money(intro.usd)} for the first ${period}, then ${planPriceText(plan)}`
    : planPriceText(plan);
}

/** "$14.99 a month or $5 a week" */
export const PREMIUM_PRICE_TEXT = `${planPriceText("monthly")} or ${planPriceText("weekly")}`;
/** The same with the lower first week, for people who can still get it. */
export const PREMIUM_OFFER_TEXT = `${planPriceText("monthly")}, or ${planOfferText("weekly", true)}`;

/** The offer line for one account. */
export function premiumOfferText(introAvailable: boolean) {
  return introAvailable ? PREMIUM_OFFER_TEXT : PREMIUM_PRICE_TEXT;
}

/**
 * How much less a month costs than paying weekly (52 weeks over 12 months),
 * rounded down to a multiple of 5 so the copy never says too much.
 */
export const MONTHLY_SAVING_PERCENT =
  Math.floor(
    (1 - PREMIUM_PLANS.monthly.usd / ((PREMIUM_PLANS.weekly.usd * 52) / 12)) *
      20,
  ) * 5;

export function isPlanId(value: unknown): value is PlanId {
  return (
    typeof value === "string" && (PLAN_IDS as readonly string[]).includes(value)
  );
}
