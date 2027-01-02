import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { TRIAL_OFFER } from "@/shared/paywall";

/**
 * Takes the place of "Apply directly" for a guest while the launch offer is on
 * (src/shared/paywall.ts): the apply link comes with an account.
 */
export function SignUpToApplyButton({ href }: { href: string }) {
  return (
    <Button
      asChild
      size="lg"
      className="h-12 min-h-12 min-w-0 flex-1 text-base"
    >
      <Link to={href}>Sign up to apply</Link>
    </Button>
  );
}

export function TrialOfferLine() {
  return (
    <p className="text-center text-sm text-muted-foreground">{TRIAL_OFFER}</p>
  );
}
