import { ChevronDown, Lock } from "lucide-react";
import {
  PREMIUM,
  PREMIUM_PRICE,
  PREMIUM_TRIAL_DAYS,
} from "@/shared/premium-plans";

/** The one Premium price: "$19 a month", tax included, cancel anytime. */
export function PlanPrice({ trial }: { trial: boolean }) {
  return (
    <div>
      <p className="text-3xl font-semibold tracking-tight text-foreground">
        {PREMIUM_PRICE}
        <span className="ml-1 text-sm font-normal text-muted-foreground">
          {PREMIUM.per}
        </span>
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        {trial && `First ${PREMIUM_TRIAL_DAYS} days free. `}
        Tax included. Cancel anytime.
      </p>
    </div>
  );
}

/** Under the pay button: the secure checkout line and the billing details. */
export function CheckoutFootnote({
  testMode,
  trial,
}: {
  testMode?: boolean;
  trial: boolean;
}) {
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
          {trial && (
            <li>
              Nothing is charged for the first {PREMIUM_TRIAL_DAYS} days. Cancel
              before they end and you pay nothing.
            </li>
          )}
          <li>The price is in US dollars and includes tax.</li>
          <li>
            Pay by card, or UPI in India (the price is shown in rupees at
            checkout).
          </li>
          <li>Premium renews every month until you cancel.</li>
          <li>Cancel anytime from Profile → Your plan.</li>
          {testMode && <li>Test mode: no real money is taken.</li>}
        </ul>
      </details>
    </div>
  );
}
