import { LockedIcon } from "@/components/ui/icons";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { capture } from "@/lib/analytics";
import { usePlan } from "@/lib/customer/plan";
import { cn } from "@/lib/utils";
import { FREE_TRIAL_ON } from "@/shared/paywall";
import { premiumOfferText } from "@/shared/premium-plans";

/** The plans and prices this account can get, in words. */
function useOffer() {
  return premiumOfferText(usePlan()?.intro_available === true);
}

/**
 * Bottom bar on job lists for a Free customer while checkout is on: the apply
 * links are for Premium. The button opens /pricing to pick a plan. In the last days of the free trial (`trialDaysLeft` 1 to 3)
 * it says when the trial ends.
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
      className="fixed inset-x-0 bottom-0 z-dropdown border-t border-line bg-popover px-4 py-3"
    >
      <div className="mx-auto flex max-w-feed flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-2 text-sm text-foreground">
          <LockedIcon className="text-primary" />
          {trialDaysLeft > 0 ? (
            <span>
              Your free trial ends in {trialDaysLeft}{" "}
              {trialDaysLeft === 1 ? "day" : "days"}.{" "}
              <span className="text-muted-foreground">
                Keep the apply links: {offer}.
              </span>
            </span>
          ) : (
            <span>
              {FREE_TRIAL_ON
                ? "Your free trial is over. You can still see every job."
                : "You can see every job."}{" "}
              <span className="text-muted-foreground">
                To apply, get Premium. It’s {offer}.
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
 * Takes the place of "Apply directly" for a Free customer, or for a guest
 * (`signupHref`), who signs up first. No price here (Durga,
 * 27 Dec 2026): the plans are one click away.
 */
export function UnlockApplyButton({
  className,
  signupHref,
}: {
  className?: string;
  signupHref?: string;
}) {
  return (
    <Button
      asChild
      size="lg"
      className={cn("h-12 min-h-12 min-w-0 gap-2 text-base", className)}
    >
      <Link
        to={signupHref ?? "/pricing"}
        onClick={() => {
          if (!signupHref)
            capture("premium_plans_opened", { from: "job_detail" });
        }}
      >
        <LockedIcon />
        Apply with Premium
      </Link>
    </Button>
  );
}
