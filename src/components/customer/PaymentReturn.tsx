import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { BillingSummary } from "@/components/customer/PlanCard";
import { capture } from "@/lib/analytics";
import { CustomerApiError, customerRequest } from "@/lib/customer/api";
import { loadPlan, setPaymentConfirming } from "@/lib/customer/plan";

/**
 * What the checkout adds to the return address. All of it goes from the
 * address again: it is not a search, and it can hold the buyer's email.
 */
export const PAYMENT_RETURN_PARAMS = [
  "billing",
  "subscription_id",
  "payment_id",
  "status",
  "email",
  "license_key",
];

/** Statuses in the return address that mean nothing was paid. */
const NOT_PAID = new Set(["failed", "cancelled", "expired"]);

type Step = "confirming" | "premium" | "late" | "failed" | "signed-out";

/**
 * On the jobs page (/explore?billing=done) right after paying: says that the
 * payment is being confirmed, then that Premium is on. The confirmation can
 * take a few seconds to arrive, so it asks for up to about 30 seconds.
 */
export function PaymentReturn({ onPremium }: { onPremium: () => void }) {
  const [params, setParams] = useSearchParams();
  const [back] = useState(() =>
    params.get("billing") === "done"
      ? { failed: NOT_PAID.has(params.get("status") ?? "") }
      : null,
  );
  const [step, setStep] = useState<Step>("confirming");
  // Accounts made with an email code have no password: offer one, optional.
  const [noPassword, setNoPassword] = useState(false);
  const done = useRef(onPremium);
  done.current = onPremium;

  useEffect(() => {
    if (!back) return;
    let active = true;
    let tries = 0;
    let timer = 0;
    const finish = (next: Step) => {
      setPaymentConfirming(false);
      setStep(next);
    };
    const check = () =>
      customerRequest<BillingSummary>("/api/customer/billing")
        .then((res) => {
          if (!active) return;
          if (res.plan === "premium") {
            finish("premium");
            void loadPlan(true);
            done.current();
            // Count it once.
            const key = `applystraight.premium-seen.${res.subscription?.current_period_end ?? ""}`;
            if (!sessionStorage.getItem(key)) {
              sessionStorage.setItem(key, "1");
              capture("premium_started", { mode: res.mode });
            }
          } else if (back.failed) finish("failed");
          else if (tries++ < 10) timer = window.setTimeout(check, 3000);
          else finish("late");
        })
        .catch((error: unknown) => {
          if (!active) return;
          finish(
            error instanceof CustomerApiError && error.status === 401
              ? "signed-out"
              : "late",
          );
        });
    // No "Get Premium" bar while the payment is on its way.
    setPaymentConfirming(!back.failed);
    void check();
    void customerRequest<{ has_password: boolean }>("/api/customer/password")
      .then((res) => {
        if (active) setNoPassword(!res.has_password);
      })
      .catch(() => {});
    return () => {
      active = false;
      window.clearTimeout(timer);
      setPaymentConfirming(false);
    };
  }, [back]);

  // Only "billing" stays until the answer is known, so a reload asks again.
  const drop = PAYMENT_RETURN_PARAMS.filter(
    (name) =>
      params.has(name) &&
      !(name === "billing" && step === "confirming" && !back?.failed),
  ).join(" ");
  useEffect(() => {
    if (!back || !drop) return;
    setParams(
      (current) => {
        const cleaned = new URLSearchParams(current);
        for (const name of drop.split(" ")) cleaned.delete(name);
        return cleaned;
      },
      { replace: true, preventScrollReset: true },
    );
  }, [back, drop, setParams]);

  if (!back) return null;
  if (step === "premium")
    return (
      <Alert variant="success" role="status">
        <AlertDescription>
          <p>
            Payment received. You're on Premium: you can apply to every job now,
            new ones too.
          </p>
          {noPassword && (
            <p>
              Optional: sign in without waiting for an email code.{" "}
              <Link className="text-link" to="/set-password?next=%2Fexplore">
                Set a password
              </Link>
            </p>
          )}
        </AlertDescription>
      </Alert>
    );
  if (step === "failed")
    return (
      <Alert variant="warning" role="alert">
        <AlertDescription>
          <p>
            Your payment didn't go through, so Premium isn't on yet.{" "}
            <Link className="text-link" to="/pricing">
              Try again
            </Link>
          </p>
        </AlertDescription>
      </Alert>
    );
  if (back.failed) return null;
  return (
    <Alert variant="info" role="status">
      <AlertDescription>
        {step === "confirming" ? (
          <p>
            Thanks. We're confirming your payment. This usually takes a few
            seconds.
          </p>
        ) : step === "signed-out" ? (
          <p>
            Thanks.{" "}
            <Link className="text-link" to="/login?next=%2Fexplore">
              Sign in
            </Link>{" "}
            to use Premium.
          </p>
        ) : (
          <p>
            We haven't had the payment confirmation yet. If you paid, Premium
            turns on by itself within a few minutes, so there's no need to pay
            again. Questions? Email hello@applystraight.com.
          </p>
        )}
      </AlertDescription>
    </Alert>
  );
}
