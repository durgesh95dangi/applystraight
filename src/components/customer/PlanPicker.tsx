import { useId, useState } from "react";
import { ChevronDown, Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";
import {
  DEFAULT_PLAN_ID,
  firstPayment,
  isPlanId,
  money,
  MONTHLY_SAVING_PERCENT,
  PLAN_IDS,
  planPriceText,
  PREMIUM_PLANS,
  type PlanId,
} from "@/shared/premium-plans";

const CHOICE_KEY = "applystraight.plan";

/**
 * The picked plan. Kept for this tab, so a visitor who picks one on /pricing
 * finds it picked on /welcome after signing up. A plan in the address
 * (`linked`) wins: the emailed code or Google may open a new tab.
 */
export function usePlanChoice(linked?: string | null) {
  const [plan, setPlan] = useState<PlanId>(() => {
    if (isPlanId(linked)) return linked;
    try {
      const saved = sessionStorage.getItem(CHOICE_KEY);
      return isPlanId(saved) ? saved : DEFAULT_PLAN_ID;
    } catch {
      return DEFAULT_PLAN_ID;
    }
  });
  const choose = (next: PlanId) => {
    setPlan(next);
    try {
      sessionStorage.setItem(CHOICE_KEY, next);
    } catch {
      // Private mode: the choice lasts until the page closes.
    }
  };
  return [plan, choose] as const;
}

/** "Start for $1" or "Get Premium for $14.99": what is paid today. */
export function payLabel(plan: PlanId, introAvailable: boolean) {
  const today = money(firstPayment(plan, introAvailable));
  return introAvailable && PREMIUM_PLANS[plan].intro
    ? `Start for ${today}`
    : `Get Premium for ${today}`;
}

/** Monthly or weekly. `intro`: this person can still get the $1 first week. */
export function PlanPicker({
  plan,
  onChange,
  intro,
}: {
  plan: PlanId;
  onChange: (plan: PlanId) => void;
  intro: boolean;
}) {
  const id = useId();
  return (
    <div className="space-y-2">
      <RadioGroup
        aria-label="Choose a plan"
        value={plan}
        onValueChange={(value) => isPlanId(value) && onChange(value)}
      >
        {PLAN_IDS.map((option) => {
          const { name, period, intro: first } = PREMIUM_PLANS[option];
          const lower = intro && first !== null;
          return (
            <label
              key={option}
              htmlFor={`${id}-${option}`}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors",
                plan === option
                  ? "border-primary bg-accent"
                  : "border-border bg-card hover:border-ring/50",
              )}
            >
              <RadioGroupItem
                id={`${id}-${option}`}
                value={option}
                className="mt-1"
              />
              <span className="min-w-0 flex-1 space-y-1">
                <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                  {name}
                  {option === "monthly" && <Badge>Best value</Badge>}
                </span>
                <span className="block text-foreground">
                  <span className="text-2xl font-semibold tracking-tight">
                    {money(firstPayment(option, intro))}
                  </span>{" "}
                  <span className="text-sm text-muted-foreground">
                    {lower ? `for the first ${period}` : `a ${period}`}
                  </span>
                </span>
                <span className="block text-sm text-muted-foreground">
                  {option === "monthly"
                    ? `About ${MONTHLY_SAVING_PERCENT}% cheaper than paying weekly`
                    : lower
                      ? `Then ${planPriceText(option)}`
                      : `Renews every ${period}`}
                </span>
              </span>
            </label>
          );
        })}
      </RadioGroup>
      <p className="text-sm text-muted-foreground">
        Tax included. Cancel anytime.
      </p>
    </div>
  );
}

/** Under the pay button: the secure checkout line and the billing details. */
export function CheckoutFootnote({
  testMode,
  plan,
  intro,
}: {
  testMode?: boolean;
  plan: PlanId;
  intro: boolean;
}) {
  const { usd, period, intro: first } = PREMIUM_PLANS[plan];
  return (
    <div className="space-y-2 text-center text-sm text-muted-foreground">
      <p className="flex items-center justify-center gap-1.5">
        <Lock className="size-3.5" aria-hidden="true" />
        Secure checkout by Dodo Payments
      </p>
      <details className="group text-left">
        <summary className="mx-auto flex w-fit cursor-pointer list-none items-center gap-1 font-medium text-foreground/80 hover:text-foreground [&::-webkit-details-marker]:hidden">
          Billing details
          <ChevronDown
            className="size-4 transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
          {intro && first ? (
            <>
              <li>
                You pay {money(first.usd)} today. After {first.days} days it’s{" "}
                {money(usd)}, then {money(usd)} every {period} until you cancel.
              </li>
              <li>The {money(first.usd)} week is once per account.</li>
            </>
          ) : (
            <li>
              You pay {money(usd)} today, then {money(usd)} every {period} until
              you cancel.
            </li>
          )}
          <li>The price is in US dollars and includes tax.</li>
          <li>
            Pay by card, or UPI in India (the price is shown in rupees at
            checkout).
          </li>
          <li>Cancel anytime from Profile → Your plan.</li>
          {testMode && <li>Test mode: no real money is taken.</li>}
        </ul>
      </details>
    </div>
  );
}
