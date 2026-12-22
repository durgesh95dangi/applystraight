import { useEffect, useState } from "react";
import { Crown } from "lucide-react";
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
  PREMIUM_PLAN_ID,
  PREMIUM_PRICE_TEXT,
  type PlanId,
} from "@/shared/premium-plans";

export type BillingSummary = {
  enabled: boolean;
  mode: "test" | "live" | null;
  plan: "free" | "premium";
  /** Free trial length in days, started at checkout (card or UPI added). */
  trial_days?: number;
  /** Older accounts' no-card trial: when it ends. Null otherwise. */
  trial_ends_at?: string | null;
  /** No plan yet: checkout starts the free trial. */
  trial_available?: boolean;
  /** Plans checkout can sell (src/shared/premium-plans.ts). */
  plans?: PlanId[];
  subscription: {
    status: string;
    /** Null: an earlier plan (weekly, 3 months, old price), still Premium. */
    plan?: PlanId | null;
    current_period_end: string | null;
    cancel_at_period_end: boolean;
    /** In the free days of a checkout trial; the first charge is current_period_end. */
    trialing?: boolean;
    can_manage: boolean;
    /** Premium and renewing: can cancel at the end of the paid month. */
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
  from: "pricing" | "profile" | "onboarding" | "unlock_bar" | "job_detail",
) {
  capture("premium_checkout_started", { from, plan: PREMIUM_PLAN_ID });
  const res = await customerRequest<{ checkout_url: string }>(
    "/api/customer/billing/checkout",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan: PREMIUM_PLAN_ID }),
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
  // 2026); once they have paid or started the trial, offer one, optional.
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
          ? `Your plan is cancelled. Premium stays on until ${end ? formatDate(end) : "the end of this month"}, and you won't be charged again.`
          : "Premium will keep renewing.",
      );
    }, false);

  return (
    <Card id="plan" className="scroll-mt-24">
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1 basis-60 space-y-1">
            <p className="flex flex-wrap items-center gap-2 text-base font-semibold text-foreground">
              <Crown className="size-4 text-primary" aria-hidden="true" />
              Your plan:{" "}
              {premium
                ? sub?.trialing
                  ? "Premium free trial"
                  : "Premium"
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
                    : sub.trialing
                      ? `Free until ${formatDate(sub.current_period_end)}, then ${PREMIUM_PRICE_TEXT}.`
                      : `Renews on ${formatDate(sub.current_period_end)}.`)}
              </p>
            ) : trialEnd ? (
              <p className="text-caption">
                You can apply to new jobs right away until{" "}
                {formatDate(trialEnd)}. After that, Premium is{" "}
                {PREMIUM_PRICE_TEXT}.
              </p>
            ) : problem ? (
              <p className="text-caption">
                <StatusIndicator tone="warning" label="Payment failed" /> Until
                it&apos;s paid, the apply link on new jobs opens after 2 days.
              </p>
            ) : (
              <p className="text-caption">
                {sub && sub.status !== "expired" && !problem
                  ? `${statusText[sub.status] ?? sub.status}. `
                  : ""}
                Premium gives you the apply link on new jobs right away, without
                the 2-day wait: {PREMIUM_PRICE_TEXT}
                {summary.trial_available
                  ? `, and the first ${summary.trial_days ?? 7} days are free.`
                  : "."}{" "}
                <Link className="text-link" to="/pricing">
                  See pricing
                </Link>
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
            <Button
              type="button"
              className="min-h-11"
              loading={busy}
              onClick={() => void run(() => startPremiumCheckout("profile"))}
            >
              {summary.trial_available ? "Start free trial" : "Get Premium"}
            </Button>
          )}
        </div>
        {sub?.can_cancel && (
          <p className="text-caption">
            {sub.plan
              ? `${PREMIUM_PRICE_TEXT}, renews until you cancel.`
              : "Renews until you cancel."}{" "}
            <button
              type="button"
              className="text-link underline-offset-4 hover:underline"
              onClick={() => setConfirmCancel(true)}
            >
              Cancel Premium
            </button>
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
              {sub.trialing
                ? "Your free trial has started. You can apply to every job now, and nothing is charged until the trial ends."
                : "Payment received. You're on Premium: you can apply to every job now, new ones too."}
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
        description={`You won't be charged again. Premium stays on until ${sub?.current_period_end ? formatDate(sub.current_period_end) : "the end of the month you paid for"}, then the apply link on new jobs opens after 2 days again. You can keep Premium any time before then.`}
        confirmLabel="Cancel Premium"
        cancelLabel="Keep Premium"
        destructive
        busy={busy}
        onConfirm={() => changeCancel(true)}
      />
    </Card>
  );
}
