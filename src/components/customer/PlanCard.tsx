import { useEffect, useState } from "react";
import { Crown } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StatusIndicator } from "@/components/customer/Feedback";
import { capture } from "@/lib/analytics";
import { customerRequest } from "@/lib/customer/api";

export type BillingSummary = {
  enabled: boolean;
  mode: "test" | "live" | null;
  plan: "free" | "premium";
  /** Free trial length in days (no card). */
  trial_days?: number;
  /** While the free trial runs: when it ends. Null after it ends. */
  trial_ends_at?: string | null;
  subscription: {
    status: string;
    current_period_end: string | null;
    cancel_at_period_end: boolean;
    can_manage: boolean;
  } | null;
};

const statusText: Record<string, string> = {
  pending: "Payment pending",
  active: "Active",
  on_hold: "On hold: payment failed",
  paused: "Paused",
  cancelled: "Cancelled",
  failed: "Payment failed",
  expired: "Ended",
  past_due: "Payment overdue",
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** Sends the signed-in customer to Dodo's hosted checkout. */
export async function startPremiumCheckout(
  from: "pricing" | "profile" | "onboarding" | "unlock_bar" | "job_detail",
) {
  capture("premium_checkout_started", { from });
  const res = await customerRequest<{ checkout_url: string }>(
    "/api/customer/billing/checkout",
    { method: "POST" },
  );
  window.location.assign(res.checkout_url);
}

/** Plan section of the profile page: Free or Premium, upgrade or manage. */
export function PlanCard() {
  const [summary, setSummary] = useState<BillingSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [params] = useSearchParams();
  const returned = params.get("billing") === "done";

  useEffect(() => {
    let active = true;
    let tries = 0;
    let timer = 0;
    // After checkout, the payment confirmation can take a few seconds to
    // arrive, so check again for up to about 30 seconds.
    const load = () =>
      customerRequest<BillingSummary>("/api/customer/billing")
        .then((res) => {
          if (!active) return;
          setSummary(res);
          // Back from checkout and Premium is on: count it once.
          if (returned && res.plan === "premium") {
            const key = `applystraight.premium-seen.${res.subscription?.current_period_end ?? ""}`;
            if (!sessionStorage.getItem(key)) {
              sessionStorage.setItem(key, "1");
              capture("premium_started", { mode: res.mode });
            }
          }
          if (returned && res.plan !== "premium" && tries++ < 10)
            timer = window.setTimeout(load, 3000);
        })
        .catch(() => {});
    void load();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [returned]);

  if (!summary || (!summary.enabled && !summary.subscription)) return null;

  const sub = summary.subscription;
  const premium = summary.plan === "premium";
  const trialEnd = !premium && summary.enabled ? summary.trial_ends_at : null;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Card id="plan" className="scroll-mt-24">
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1 basis-60 space-y-1">
            <p className="flex flex-wrap items-center gap-2 text-base font-semibold text-foreground">
              <Crown className="size-4 text-primary" aria-hidden="true" />
              Your plan:{" "}
              {premium ? "Premium" : trialEnd ? "Free trial" : "Free"}
              {summary.mode === "test" && (
                <Badge variant="outline">Test mode</Badge>
              )}
            </p>
            {premium && sub ? (
              <p className="text-caption">
                <StatusIndicator
                  tone={sub.status === "active" ? "success" : "warning"}
                  label={statusText[sub.status] ?? sub.status}
                />{" "}
                {sub.current_period_end &&
                  (sub.cancel_at_period_end || sub.status === "cancelled"
                    ? `Premium ends on ${formatDate(sub.current_period_end)}.`
                    : `Renews on ${formatDate(sub.current_period_end)}.`)}
              </p>
            ) : trialEnd ? (
              <p className="text-caption">
                Every company and apply link is open until{" "}
                {formatDate(trialEnd)}. No card needed. After that, Premium is
                $9 a month.
              </p>
            ) : (
              <p className="text-caption">
                {sub && sub.status !== "expired"
                  ? `${statusText[sub.status] ?? sub.status}. `
                  : ""}
                Premium adds early alerts for new jobs that match you.{" "}
                <Link className="text-link" to="/pricing">
                  See pricing
                </Link>
              </p>
            )}
          </div>
          {sub?.can_manage && (
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              loading={busy}
              onClick={() =>
                void run(async () => {
                  capture("billing_portal_opened");
                  const res = await customerRequest<{ link: string }>(
                    "/api/customer/billing/portal",
                    { method: "POST" },
                  );
                  window.location.assign(res.link);
                })
              }
            >
              Manage billing
            </Button>
          )}
          {!premium && summary.enabled && (
            <Button
              type="button"
              className="min-h-11"
              loading={busy}
              onClick={() => void run(() => startPremiumCheckout("profile"))}
            >
              Go Premium
            </Button>
          )}
        </div>
        {returned && !premium && (
          <Alert variant="info" role="status">
            <AlertDescription>
              Thanks. We are confirming your payment; this usually takes a few
              seconds.
            </AlertDescription>
          </Alert>
        )}
        {error && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}
