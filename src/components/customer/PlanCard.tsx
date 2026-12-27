import { useEffect, useState } from "react";
import { PremiumIcon } from "@/components/ui/icons";
import { Link, useSearchParams } from "react-router-dom";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmationDialog } from "@/components/customer/ConfirmationDialog";
import { StatusIndicator } from "@/components/customer/Feedback";
import { capture } from "@/lib/analytics";
import { customerRequest } from "@/lib/customer/api";
import {
  money,
  planPriceText,
  PREMIUM_PLANS,
  premiumOfferText,
  type PlanId,
} from "@/shared/premium-plans";

export type BillingSummary = {
  enabled: boolean;
  mode: "test" | "live" | null;
  plan: "free" | "premium";
  /** When the free trial (without a card) ends. Null once it has. */
  trial_ends_at?: string | null;
  /** The weekly plan's first week is $1. False while that offer is off. */
  intro_available?: boolean;
  /** Plans checkout can sell (src/shared/premium-plans.ts). */
  plans?: PlanId[];
  subscription: {
    status: string;
    plan: PlanId;
    current_period_end: string | null;
    cancel_at_period_end: boolean;
    /** The $1 week: full price from current_period_end. */
    first_period?: boolean;
    can_manage: boolean;
    /** Premium and renewing: can cancel at the end of the paid period. */
    can_cancel?: boolean;
    /** Cancellation scheduled: can keep Premium instead. */
    can_resume?: boolean;
    /** The last renewal failed: update the card or UPI. */
    payment_problem?: boolean;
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
  from: "pricing" | "onboarding",
  plan: PlanId,
) {
  capture("premium_checkout_started", { from, plan });
  const res = await customerRequest<{ checkout_url: string }>(
    "/api/customer/billing/checkout",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan }),
    },
  );
  window.location.assign(res.checkout_url);
}

/** Plan section of the profile page: Free or Premium, upgrade or manage. */
export function PlanCard() {
  const [summary, setSummary] = useState<BillingSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [params] = useSearchParams();
  const returned = params.get("billing") === "done";
  // Back from checkout and still waiting for Dodo's confirmation.
  const [confirming, setConfirming] = useState(returned);
  // Email-code accounts have no password (none is asked at sign-up, 21 Dec
  // 2026); once they have paid, offer one, optional.
  const [noPassword, setNoPassword] = useState(false);
  useEffect(() => {
    if (!returned) return;
    let active = true;
    void customerRequest<{ has_password: boolean }>("/api/customer/password")
      .then((res) => {
        if (active) setNoPassword(!res.has_password);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [returned]);

  useEffect(() => {
    let active = true;
    let tries = 0;
    let timer = 0;
    setConfirming(returned);
    // After checkout, the payment confirmation can take a few seconds to
    // arrive, so check again for up to about 30 seconds.
    const load = () =>
      customerRequest<BillingSummary>("/api/customer/billing")
        .then((res) => {
          if (!active) return;
          setSummary(res);
          // Back from checkout and Premium is on: count it once.
          if (returned && res.plan === "premium") {
            setConfirming(false);
            const key = `applystraight.premium-seen.${res.subscription?.current_period_end ?? ""}`;
            if (!sessionStorage.getItem(key)) {
              sessionStorage.setItem(key, "1");
              capture("premium_started", { mode: res.mode });
            }
          }
          if (returned && res.plan !== "premium") {
            if (tries++ < 10) timer = window.setTimeout(load, 3000);
            else setConfirming(false);
          }
        })
        .catch(() => {
          if (active) setConfirming(false);
        });
    void load();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [returned]);

  // The card appears only once billing has loaded, after the profile page has
  // already tried to scroll to #plan, so scroll here (e.g. back from checkout).
  const loaded = summary !== null;
  useEffect(() => {
    if (loaded && window.location.hash === "#plan")
      document.getElementById("plan")?.scrollIntoView({ block: "start" });
  }, [loaded]);

  if (!summary || (!summary.enabled && !summary.subscription)) return null;

  const sub = summary.subscription;
  const premium = summary.plan === "premium";
  const problem = Boolean(sub?.payment_problem);
  const intro = summary.intro_available === true;
  const trialEnd =
    !premium && !problem && summary.enabled ? summary.trial_ends_at : null;

  async function run(action: () => Promise<void>, stayBusy = true) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      if (!stayBusy) setBusy(false);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const openPortal = () =>
    void run(async () => {
      capture("billing_portal_opened");
      const res = await customerRequest<{ link: string }>(
        "/api/customer/billing/portal",
        { method: "POST" },
      );
      window.location.assign(res.link);
    });

  const changeCancel = (cancel: boolean) =>
    void run(async () => {
      const res = await customerRequest<BillingSummary>(
        `/api/customer/billing/${cancel ? "cancel" : "resume"}`,
        { method: "POST" },
      );
      capture(cancel ? "premium_cancel_scheduled" : "premium_cancel_undone");
      setSummary(res);
      setConfirmCancel(false);
      const end = res.subscription?.current_period_end;
      setNotice(
        cancel
          ? `Your plan is cancelled. Premium stays on until ${end ? formatDate(end) : "the end of the time you paid for"}, and you won't be charged again.`
          : "Premium will keep renewing.",
      );
    }, false);

  return (
    <Card id="plan" className="scroll-mt-24">
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1 basis-60 space-y-1">
            <p className="flex flex-wrap items-center gap-2 text-base font-semibold text-foreground">
              <PremiumIcon className="text-primary" />
              Your plan:{" "}
              {premium && sub
                ? `Premium, ${PREMIUM_PLANS[sub.plan].name.toLowerCase()}`
                : problem
                  ? "Premium (paused)"
                  : trialEnd
                    ? "Free trial"
                    : "Free"}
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
                    : sub.first_period
                      ? `You paid ${money((PREMIUM_PLANS[sub.plan].intro ?? PREMIUM_PLANS[sub.plan]).usd)} for the first ${PREMIUM_PLANS[sub.plan].period}. The next payment is ${money(PREMIUM_PLANS[sub.plan].usd)} on ${formatDate(sub.current_period_end)}.`
                      : `Renews on ${formatDate(sub.current_period_end)}.`)}
              </p>
            ) : trialEnd ? (
              <p className="text-caption">
                You get the full details and apply link of every job until{" "}
                {formatDate(trialEnd)}. After that, Premium is{" "}
                {premiumOfferText(intro)}.
              </p>
            ) : problem ? (
              <p className="text-caption">
                <StatusIndicator tone="warning" label="Payment failed" /> Until
                it&apos;s paid, you can see every job but not the full details
                and apply links.
              </p>
            ) : (
              <p className="text-caption">
                {sub && sub.status !== "expired" && !problem
                  ? `${statusText[sub.status] ?? sub.status}. `
                  : ""}
                You can see every job. Premium gives you the full details and
                apply links too. It’s {premiumOfferText(intro)}.
              </p>
            )}
          </div>
          {sub?.can_resume && (
            <Button
              type="button"
              className="min-h-11"
              loading={busy}
              onClick={() => changeCancel(false)}
            >
              Keep Premium
            </Button>
          )}
          {sub?.can_manage && (
            <Button
              type="button"
              variant={problem ? "default" : "outline"}
              className="min-h-11"
              loading={busy}
              onClick={openPortal}
            >
              {problem ? "Update payment method" : "Manage billing"}
            </Button>
          )}
          {!premium && !problem && !confirming && summary.enabled && (
            <Button asChild className="min-h-11">
              <Link
                to="/pricing"
                onClick={() =>
                  capture("premium_plans_opened", { from: "profile" })
                }
              >
                Get Premium
              </Link>
            </Button>
          )}
        </div>
        {sub?.can_cancel && (
          <p className="text-caption">
            {planPriceText(sub.plan)}, renews until you cancel.{" "}
            <Button
              variant="link"
              size="sm"
              className="px-0"
              onClick={() => setConfirmCancel(true)}
            >
              Cancel Premium
            </Button>
          </p>
        )}
        {problem && (
          <Alert variant="warning" role="alert">
            <AlertDescription>
              Your last payment didn't go through. Update your card or UPI and
              we'll try again. Premium turns back on as soon as it's paid.
            </AlertDescription>
          </Alert>
        )}
        {notice && (
          <Alert variant="success" role="status">
            <AlertDescription>{notice}</AlertDescription>
          </Alert>
        )}
        {returned && premium && sub?.can_cancel && !notice && (
          <Alert variant="success" role="status">
            <AlertDescription>
              Payment received. You're on Premium: you can apply to every job
              now, new ones too.
            </AlertDescription>
          </Alert>
        )}
        {returned && premium && noPassword && (
          <p className="text-caption">
            Optional: sign in without waiting for an email code.{" "}
            <Link
              className="text-link"
              to="/set-password?next=%2Fprofile%23plan"
            >
              Set a password
            </Link>
          </p>
        )}
        {returned && !premium && !problem && confirming && (
          <Alert variant="info" role="status">
            <AlertDescription>
              Thanks. We're confirming your payment. This usually takes a few
              seconds.
            </AlertDescription>
          </Alert>
        )}
        {returned && !premium && !problem && !confirming && (
          <Alert variant="info" role="status">
            <AlertDescription>
              We haven't had the payment confirmation yet. If you paid, Premium
              turns on by itself within a few minutes, so there's no need to pay
              again. Questions? Email hello@applystraight.com.
            </AlertDescription>
          </Alert>
        )}
        {error && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </CardContent>
      <ConfirmationDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title="Cancel Premium?"
        description={`You won't be charged again. Premium stays on until ${sub?.current_period_end ? formatDate(sub.current_period_end) : "the end of the time you paid for"}, then you can still see every job, but not the full details and apply links. You can keep Premium any time before then.`}
        confirmLabel="Cancel Premium"
        cancelLabel="Keep Premium"
        destructive
        busy={busy}
        onConfirm={() => changeCancel(true)}
      />
    </Card>
  );
}
