import posthog from "posthog-js";

/**
 * Product analytics through PostHog (US cloud: the project lives there).
 *
 * Off unless VITE_POSTHOG_KEY is set at build time; tests and the QA server
 * blank it (scripts/dev.mjs). Admin pages are never tracked, and an admin who
 * signs in to the customer app stops tracking in that browser.
 *
 * Nothing starts, and nothing is saved in the browser, until the visitor says
 * yes to the cookie question (public/consent.js).
 *
 * Privacy: people are identified by their account id only, never by email
 * or name. Session replays mask every input and any element marked
 * `data-private`. Event properties must not carry emails, names or codes.
 */

const KEY = (import.meta.env.VITE_POSTHOG_KEY as string | undefined)?.trim();
const HOST =
  (import.meta.env.VITE_POSTHOG_HOST as string | undefined)?.trim() ||
  "https://us.i.posthog.com";

let started = false;
/** Signed in before the visitor said yes: linked once PostHog starts. */
let signedIn: { userId: string; traits: AnalyticsProperties } | null = null;

function hasConsent() {
  try {
    return localStorage.getItem("as-consent") === "yes";
  } catch {
    return false;
  }
}

function isAdminPath(path: string) {
  return path === "/admin" || path.startsWith("/admin/");
}

/** Starts PostHog now, or as soon as the visitor says yes to cookies. */
export function startAnalytics(): void {
  if (!KEY || typeof window === "undefined") return;
  if (hasConsent()) start();
  else window.addEventListener("as-consent", start, { once: true });
}

/** Once, and never in the admin app. */
function start(): void {
  if (started || !KEY || isAdminPath(window.location.pathname)) return;
  started = true;
  try {
    posthog.init(KEY, {
      api_host: HOST,
      // Single-page app: a page view on every route change.
      capture_pageview: "history_change",
      capture_pageleave: true,
      // Anonymous visitors are counted but get no person profile until sign-in.
      person_profiles: "identified_only",
      persistence: "localStorage+cookie",
      session_recording: {
        maskAllInputs: true,
        maskTextSelector: "[data-private]",
      },
      before_send: (event) => {
        // Nothing from the admin app, even after an in-app navigation.
        if (event && isAdminPath(window.location.pathname)) return null;
        return event;
      },
    });
    posthog.register({ app_env: import.meta.env.DEV ? "local" : "production" });
  } catch {
    // Analytics never breaks the app.
  }
  if (signedIn) identifyUser(signedIn.userId, signedIn.traits);
}

export type AnalyticsProperties = Record<
  string,
  string | number | boolean | null | undefined | string[]
>;

/** Records one product event. A no-op when analytics is off. */
export function capture(name: string, properties: AnalyticsProperties = {}) {
  if (!started) return;
  try {
    posthog.capture(name, properties);
  } catch {
    // ignore
  }
}

/** Links later events to the signed-in account (by id only). */
export function identifyUser(
  userId: string,
  traits: AnalyticsProperties = {},
): void {
  signedIn = { userId, traits };
  if (traits.role === "admin") {
    try {
      // Read by public/google-tag.js: no Google Analytics for staff.
      localStorage.setItem("as-google-off", "1");
    } catch {
      // ignore
    }
  }
  if (!started) return;
  try {
    if (traits.role === "admin") {
      // Staff browsing the customer app are not customers.
      posthog.opt_out_capturing();
      return;
    }
    if (posthog.get_distinct_id() !== userId) posthog.identify(userId, traits);
    else posthog.setPersonProperties(traits);
  } catch {
    // ignore
  }
}

/** Forgets the signed-in account, so a shared computer is not mixed up. */
export function resetAnalytics(): void {
  signedIn = null;
  if (!started) return;
  try {
    posthog.reset();
  } catch {
    // ignore
  }
}
