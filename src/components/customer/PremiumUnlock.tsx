import { useState } from "react";
import { Lock } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { startPremiumCheckout } from "@/components/customer/PlanCard";
import { usePlan } from "@/lib/customer/plan";
import { cn } from "@/lib/utils";

/** Same price as the pricing page (LegalPages PREMIUM_PRICE). */
const PRICE = "$9";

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
 * Bottom bar on job lists for a Free customer while checkout is on: company
 * names and apply links are for Premium. In the last days of the free trial
 * (`trialDaysLeft` 1 to 3) it says when the trial ends instead.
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
      aria-label="Unlock Premium"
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
                Keep every company and apply link for {PRICE}/month.
              </span>
            </span>
          ) : (
            <span>
              Company names and apply links are hidden.{" "}
              <span className="text-muted-foreground">
                {trialOffer > 0
                  ? `Try every job free for ${trialOffer} days, then ${PRICE}/month.`
                  : `Unlock every job for ${PRICE}/month.`}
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
          {trialDaysLeft > 0
            ? "Get Premium"
            : trialOffer > 0
              ? `Start ${trialOffer}-day free trial`
              : `Unlock for ${PRICE}/month`}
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
 * Takes the place of "Apply directly" on a job page for a Free customer, or
 * for a guest (`signupHref`: sign up, then start the free trial).
 */
export function UnlockApplyButton({
  className,
  signupHref,
}: {
  className?: string;
  signupHref?: string;
}) {
  const { busy, error, go } = useCheckout("job_detail");
  const trialOffer = useTrialOffer();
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
            Sign up free to apply
          </Link>
        </Button>
        <p className="text-xs text-muted-foreground">
          See the company and apply link. First 7 days free.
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
          ? `Unlock to apply · ${trialOffer} days free`
          : `Unlock to apply · ${PRICE}/month`}
      </Button>
      <p className="text-xs text-muted-foreground">
        {trialOffer > 0
          ? `Premium shows the company and the apply link for every job. Free for ${trialOffer} days, then ${PRICE}/month. Cancel anytime.`
          : "Premium shows the company and the apply link for every job."}
      </p>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
