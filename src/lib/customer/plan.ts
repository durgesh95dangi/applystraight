import { useEffect, useSyncExternalStore } from "react";
import type { BillingSummary } from "@/components/customer/PlanCard";
import { customerRequest } from "./api";
import { useOptionalCustomerSession } from "./session";

/**
 * Free or Premium, for the paywall (19 Dec 2026): when Premium checkout is on
 * (`enabled`), a signed-in Free customer sees job cards without the company
 * (blurred) and an "Unlock" button where the apply link would be. Premium
 * customers, accounts still in their free trial (`trial_ends_at` from the
 * server: 7 days from sign-up without a card, 14 for accounts from before 21
 * Dec 2026), and everyone while payments are off, see everything.
 *
 * The server also leaves the apply link out of every job API
 * response for these accounts and for guests (server/customer/premium-access.ts).
 * The plan is read once per page load from /api/customer/billing.
 */

let value: BillingSummary | null = null;
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();
const current = () => value;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function loadPlan(force = false): Promise<void> {
  if (pending && !force) return pending;
  pending = customerRequest<BillingSummary>("/api/customer/billing")
    .then((res) => {
      value = res;
    })
    .catch(() => {
      // Unknown plan: don't lock anyone out.
      value = { enabled: false, mode: null, plan: "free", subscription: null };
    })
    .finally(() => listeners.forEach((l) => l()));
  return pending;
}

/** Days left in the free trial (rounded up), or 0 when there is none. */
export function trialDaysLeft(plan: BillingSummary | null | undefined) {
  if (!plan?.trial_ends_at) return 0;
  const ms = new Date(plan.trial_ends_at).getTime() - Date.now();
  return ms > 0 ? Math.ceil(ms / 86_400_000) : 0;
}

/** Premium, a running free trial, or payments off: nothing is locked. */
export function hasFullAccess(plan: BillingSummary | null | undefined) {
  if (!plan || !plan.enabled) return true;
  return plan.plan === "premium" || trialDaysLeft(plan) > 0;
}

/** The plan as last loaded on this page (null before it loads). */
export function usePlan() {
  return useSyncExternalStore(subscribe, current, current);
}

/** Just back from checkout, waiting for the payment to be confirmed. */
let confirming = false;
export function setPaymentConfirming(next: boolean) {
  if (confirming === next) return;
  confirming = next;
  listeners.forEach((l) => l());
}
const isConfirming = () => confirming;
export function usePaymentConfirming() {
  return useSyncExternalStore(subscribe, isConfirming, isConfirming);
}

export type PremiumLock = "locked" | "open" | "loading";

/** "locked": signed in, checkout on, not Premium, free trial over. Guests have their own card. */
export function usePremiumLock(): PremiumLock {
  const session = useOptionalCustomerSession();
  const signedIn = session?.status === "authenticated";
  const plan = useSyncExternalStore(subscribe, current, current);
  useEffect(() => {
    if (signedIn) void loadPlan();
  }, [signedIn]);
  if (!signedIn) return "open";
  if (!plan) return "loading";
  return hasFullAccess(plan) ? "open" : "locked";
}
