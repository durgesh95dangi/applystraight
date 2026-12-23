import { Lock } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { capture } from "@/lib/analytics";
import { usePlan } from "@/lib/customer/plan";
import { cn } from "@/lib/utils";
import { applyOpensIn, EARLY_APPLY_DAYS } from "@/shared/apply-access";
import { PREMIUM_OFFER_TEXT, premiumOfferText } from "@/shared/premium-plans";

/** The plans and prices this account can get, in words. */
function useOffer() {
  return premiumOfferText(usePlan()?.intro_available === true);
}

/**
 * Bottom bar on job lists for a Free customer while checkout is on: the apply
 * link of a job under 2 days old is for Premium. The button opens /pricing to
 * pick a plan. In the last days of an older
 * account's free trial (`trialDaysLeft` 1 to 3) it says when the trial ends.
 */
export function PremiumUnlockBar({
  trialDaysLeft = 0,
}: {
  trialDaysLeft?: number;
}) {
  const offer = useOffer();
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
                Keep the apply link on new jobs: {offer}.
              </span>
            </span>
          ) : (
            <span>
              Jobs open to everyone {EARLY_APPLY_DAYS} days after we find them.{" "}
              <span className="text-muted-foreground">
                Premium gets the apply link right away. It’s {offer}.
              </span>
            </span>
          )}
        </p>
        <Button asChild className="min-h-11 shrink-0 sm:px-6">
          <Link
            to="/pricing"
            onClick={() =>
              capture("premium_plans_opened", { from: "unlock_bar" })
            }
          >
            Get Premium
          </Link>
        </Button>
      </div>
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
  const offer = useOffer();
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
          {opens} Premium is {PREMIUM_OFFER_TEXT}.
        </p>
      </div>
    );
  return (
    <div className="space-y-1 text-center">
      <Button
        asChild
        size="lg"
        className={cn("h-12 min-h-12 w-full gap-2 text-base", className)}
      >
        <Link
          to="/pricing"
          onClick={() =>
            capture("premium_plans_opened", { from: "job_detail" })
          }
        >
          <Lock className="size-4" aria-hidden="true" />
          Apply with Premium
        </Link>
      </Button>
      <p className="text-xs text-muted-foreground">
        {opens} Premium is {offer}. Cancel anytime.
      </p>
    </div>
  );
}
