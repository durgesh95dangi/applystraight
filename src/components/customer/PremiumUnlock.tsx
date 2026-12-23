import { useState } from "react";
import { Lock } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { startPremiumCheckout } from "@/components/customer/PlanCard";
import { usePlan } from "@/lib/customer/plan";
import { cn } from "@/lib/utils";
import { applyOpensIn, EARLY_APPLY_DAYS } from "@/shared/apply-access";
import { PREMIUM_PRICE_TEXT, PREMIUM_TRIAL_TEXT } from "@/shared/premium-plans";

/** Free days a first checkout starts with (server/billing/dodo.ts). */
function useTrialOffer() {
  const plan = usePlan();
  return plan?.trial_available ? (plan.trial_days ?? 7) : 0;
}

function useCheckout(from: "unlock_bar" | "job_detail") {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function go() {
    setBusy(true);
    setError("");
    try {
      await startPremiumCheckout(from);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }
  return { busy, error, go };
}

/**
 * Bottom bar on job lists for a Free customer while checkout is on: the apply
 * link of a job under 2 days old is for Premium. In the last days of an older
 * account's free trial (`trialDaysLeft` 1 to 3) it says when the trial ends.
 */
export function PremiumUnlockBar({
  trialDaysLeft = 0,
}: {
  trialDaysLeft?: number;
}) {
  const { busy, error, go } = useCheckout("unlock_bar");
  const trialOffer = useTrialOffer();
  return (
    <div
      role="region"
      aria-label="Get Premium"
      className="fixed inset-x-0 bottom-0 z-dropdown border-t border-border bg-card px-4 py-3 shadow-lg"
    >
      <div className="mx-auto flex max-w-feed flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-2 text-sm text-foreground">
          <Lock className="size-4 shrink-0 text-primary" aria-hidden="true" />
          {trialDaysLeft > 0 ? (
            <span>
              Your free trial ends in {trialDaysLeft}{" "}
              {trialDaysLeft === 1 ? "day" : "days"}.{" "}
              <span className="text-muted-foreground">
                Keep the apply link on new jobs: {PREMIUM_PRICE_TEXT}.
              </span>
            </span>
          ) : (
            <span>
              Jobs open to everyone {EARLY_APPLY_DAYS} days after we find them.{" "}
              <span className="text-muted-foreground">
                {trialOffer > 0
                  ? `Premium gets the apply link right away. Free for ${trialOffer} days, then ${PREMIUM_PRICE_TEXT}.`
                  : `Premium gets the apply link right away, for ${PREMIUM_PRICE_TEXT}.`}
              </span>
            </span>
          )}
        </p>
        <Button
          type="button"
          className="min-h-11 shrink-0 sm:px-6"
          loading={busy}
          onClick={() => void go()}
        >
          {trialDaysLeft === 0 && trialOffer > 0
            ? `Start ${trialOffer}-day free trial`
            : "Get Premium"}
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-1 text-center text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Takes the place of "Apply directly" on a job under 2 days old for a Free
 * customer, or for a guest (`signupHref`). It says when anyone can apply.
 */
export function UnlockApplyButton({
  className,
  signupHref,
  foundAt,
}: {
  className?: string;
  signupHref?: string;
  /** When we first found the job (`discovered_at`). */
  foundAt: string;
}) {
  const { busy, error, go } = useCheckout("job_detail");
  const trialOffer = useTrialOffer();
  const opens = `Free for everyone ${applyOpensIn(foundAt)}.`;
  if (signupHref)
    return (
      <div className="space-y-1 text-center">
        <Button
          asChild
          size="lg"
          className={cn("h-12 min-h-12 w-full gap-2 text-base", className)}
        >
          <Link to={signupHref}>
            <Lock className="size-4" aria-hidden="true" />
            Apply with Premium
          </Link>
        </Button>
        <p className="text-xs text-muted-foreground">
          {opens} Premium is {PREMIUM_TRIAL_TEXT}.
        </p>
      </div>
    );
  return (
    <div className="space-y-1 text-center">
      <Button
        type="button"
        size="lg"
        loading={busy}
        onClick={() => void go()}
        className={cn("h-12 min-h-12 w-full gap-2 text-base", className)}
      >
        <Lock className="size-4" aria-hidden="true" />
        {trialOffer > 0
          ? `Apply now · ${trialOffer} days free`
          : "Apply with Premium"}
      </Button>
      <p className="text-xs text-muted-foreground">
        {opens}{" "}
        {trialOffer > 0
          ? `Premium is free for ${trialOffer} days, then ${PREMIUM_PRICE_TEXT}. Cancel anytime.`
          : `Premium is ${PREMIUM_PRICE_TEXT}. Cancel anytime.`}
      </p>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
