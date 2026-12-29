/**
 * Premium is sold as two plans (Durga, 23 and 26 Dec 2026):
 *   - monthly: $14.99 a month, picked first
 *   - weekly: $5 a week
 * There is no free trial (Durga, 29 Dec 2026; see FREE_TRIAL_ENDED_AT).
 * Prices are USD and include tax; Dodo's Adaptive Currency shows India its
 * price in INR (with UPI) at checkout.
 *
 * The amount charged is the one on each plan's Dodo product
 * (DODO_PAYMENTS_PRODUCT_ID_MONTHLY and _WEEKLY). Those products must match
 * the numbers here.
 *
 * The $1 first week (an account's first plan only) is off "for now": see
 * WEEKLY_INTRO_ENDED_AT. It is a paid trial set on the weekly Dodo product, 7
 * days with trial amount $1, which is still there; checkout turns it off.
 *
 * Changing a price: edit PREMIUM_PLANS. Every page, llms.txt and the search
 * texts read from it. The homepage shows no prices (Durga, 26 Dec 2026); it
 * links to /pricing. tests/seo-pages.spec.ts fails when a price is on it.
 *
 * Shared by the server and the screens.
 */
/** In the order they are shown; the first one is picked at the start. */
export const PLAN_IDS = ["monthly", "weekly"] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export const DEFAULT_PLAN_ID: PlanId = PLAN_IDS[0];

/**
 * The free trial without a card ended (Durga, 29 Dec 2026). An account created
 * before this moment keeps its FREE_TRIAL_DAYS from sign-up; later ones start
 * on the free plan. When this goes live, set it to the time of that release:
 * until then the live site still promises the trial to everyone who signs up.
 * The trial code and screens can go once the last one is over.
 */
export const FREE_TRIAL_ENDED_AT = new Date("2026-12-29T11:47:00Z");
export const FREE_TRIAL_DAYS = 7;

/**
 * When the $1 first week stopped being sold (Durga, 26 Dec 2026). To bring it
 * back, set this to null; the server, checkout, pricing page and policies
 * follow by themselves. The date also tells who is still in a $1 week they
 * bought before.
 */
export const WEEKLY_INTRO_ENDED_AT: Date | null = new Date(
  "2026-12-26T04:05:00Z",
);
export const WEEKLY_INTRO_ON = WEEKLY_INTRO_ENDED_AT === null;

type Plan = {
  name: string;
  /** Price of each payment, USD. */
  usd: number;
  /** One paid period: "$5 a week", "every week". */
  period: "week" | "month";
  /** Lower first payment, for an account's first plan, while WEEKLY_INTRO_ON. */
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
  return WEEKLY_INTRO_ON && introAvailable && intro ? intro.usd : usd;
}

/** "$1 for the first week, then $5 a week", or just "$5 a week" */
export function planOfferText(plan: PlanId, introAvailable: boolean) {
  const { period, intro } = PREMIUM_PLANS[plan];
  return WEEKLY_INTRO_ON && introAvailable && intro
    ? `${money(intro.usd)} for the first ${period}, then ${planPriceText(plan)}`
    : planPriceText(plan);
}

/** "$14.99 a month or $5 a week" */
export const PREMIUM_PRICE_TEXT = `${planPriceText("monthly")} or ${planPriceText("weekly")}`;
/** What a first plan costs: with the lower first week, while it is sold. */
export const PREMIUM_OFFER_TEXT = WEEKLY_INTRO_ON
  ? `${planPriceText("monthly")}, or ${planOfferText("weekly", true)}`
  : PREMIUM_PRICE_TEXT;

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
