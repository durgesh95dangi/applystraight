import type { OnboardingEventName } from "@/shared/onboarding-events";
import { capture } from "./analytics";

/**
 * Sign-up and onboarding funnel events, stored in our own database. The
 * anonymous id is a random id kept in this browser until sign-in; after that
 * events also carry the signed-in account. Failures are ignored.
 */
const ANONYMOUS_KEY = "applystraight.aid";

let memoryId: string | null = null;

export function anonymousId(): string {
  try {
    const saved = localStorage.getItem(ANONYMOUS_KEY);
    if (saved && /^[A-Za-z0-9-]{8,64}$/.test(saved)) return saved;
    const fresh = crypto.randomUUID();
    localStorage.setItem(ANONYMOUS_KEY, fresh);
    return fresh;
  } catch {
    memoryId ??= crypto.randomUUID();
    return memoryId;
  }
}

/** The header the code-send request carries so code_sent joins the funnel. */
export function anonymousIdHeader(): Record<string, string> {
  return { "x-applystraight-aid": anonymousId() };
}

export function track(
  name: OnboardingEventName,
  properties: Record<string, string | number | boolean | string[]> = {},
): void {
  // The same funnel step in PostHog (apply clicks are sent from
  // trackJobApplyClick instead, with where the click happened).
  if (name !== "job_apply_clicked") capture(name, properties);
  try {
    void fetch("/api/events", {
      method: "POST",
      credentials: "same-origin",
      // keepalive lets the event finish when the page navigates away.
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        anonymous_id: anonymousId(),
        properties,
      }),
    }).catch(() => undefined);
  } catch {
    // Analytics never blocks sign-up.
  }
}

/** Tracks a screen view once per mount, even under React strict mode. */
const viewedAt = new Map<string, number>();
export function trackView(
  name: OnboardingEventName,
  properties: Record<string, string | number | boolean | string[]> = {},
): void {
  const last = viewedAt.get(name) ?? 0;
  if (Date.now() - last < 1000) return;
  viewedAt.set(name, Date.now());
  track(name, properties);
}
