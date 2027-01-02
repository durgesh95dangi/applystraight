import posthog, { type CaptureResult } from "posthog-js";

/**
 * Page views and product events through PostHog, without cookies.
 * Docs: PROJECT_KNOWLEDGE/ANALYTICS-POSTHOG.md
 *
 * Nobody is asked anything, so nothing is saved in the browser, there are no
 * screen recordings and no event is linked to an account (Durga, 2 Jan 2027).
 * PostHog tells people apart with a code that changes every day ("Enable
 * cookieless tracking" must stay on in the project).
 *
 * Events go to our own address (server/event-proxy.ts), which passes them on.
 *
 * Off unless VITE_POSTHOG_KEY is set at build time. Never on admin pages, nor
 * in a browser where an admin signed in to the customer app. Event properties
 * must not carry emails, names, account ids or codes.
 */

const KEY = (import.meta.env.VITE_POSTHOG_KEY as string | undefined)?.trim();
/** Set in browsers of staff. The old name keeps the ones already marked. */
const STAFF = "as-google-off";

let on = false;

function isAdminPath(path: string) {
  return path === "/admin" || path.startsWith("/admin/");
}

function isStaff() {
  try {
    return localStorage.getItem(STAFF) === "1";
  } catch {
    return false;
  }
}

/** Once per page load, on every page. */
export function startAnalytics(): void {
  if (typeof window === "undefined") return;
  forgetOldTracking();
  if (on || !KEY || isStaff() || isAdminPath(window.location.pathname)) return;
  on = true;
  try {
    posthog.init(KEY, {
      api_host: `${window.location.origin}/api/s`,
      ui_host: "https://us.posthog.com",
      cookieless_mode: "always",
      person_profiles: "never",
      // Single-page app: a page view on every route change.
      capture_pageview: "history_change",
      capture_pageleave: true,
      // Sent at once, so someone who leaves right away is counted too.
      request_batching: false,
      autocapture: false,
      rageclick: false,
      capture_dead_clicks: false,
      capture_heatmaps: false,
      capture_performance: false,
      capture_exceptions: false,
      disable_session_recording: true,
      disable_surveys: true,
      advanced_disable_flags: true,
      disable_external_dependency_loading: true,
      before_send: (event) =>
        // Nothing from the admin app, even after an in-app navigation.
        !event || !on || isAdminPath(window.location.pathname)
          ? null
          : withoutTokens(event),
    });
    posthog.register({ app_env: import.meta.env.DEV ? "local" : "production" });
  } catch {
    // Analytics never breaks the app.
  }
}

/**
 * Deletes what Google Analytics, PostHog and the cookie question saved in this
 * browser before January 2027.
 */
function forgetOldTracking() {
  for (const area of ["localStorage", "sessionStorage"] as const)
    try {
      for (const key of Object.keys(window[area]))
        if (/^(ph_|__ph_|as-consent$|as-ga-test$)/.test(key))
          window[area].removeItem(key);
    } catch {
      // Storage unavailable: nothing was saved there.
    }
  const root = window.location.hostname.replace(/^www\./, "");
  for (const part of document.cookie.split(";")) {
    const name = part.split("=")[0].trim();
    if (!/^(ph_|_ga)/.test(name)) continue;
    for (const domain of ["", `; domain=${root}`])
      document.cookie = `${name}=; path=/; max-age=0${domain}`;
  }
}

/** Email links carry a one-time token in the address: it is not sent. */
function withoutTokens(event: CaptureResult): CaptureResult {
  for (const values of [event.properties, event.$set, event.$set_once])
    for (const [key, value] of Object.entries(values ?? {}))
      if (typeof value === "string" && /[?&#]token=/.test(value))
        values![key] = value.replace(/([?&#]token=)[^&#]*/g, "$1hidden");
  return event;
}

export type AnalyticsProperties = Record<
  string,
  string | number | boolean | null | undefined | string[]
>;

/** Records one product event. */
export function capture(name: string, properties: AnalyticsProperties = {}) {
  if (!on) return;
  try {
    posthog.capture(name, properties);
  } catch {
    // ignore
  }
}

/** Staff browsing the customer app are not customers: this browser stops. */
export function stopForStaff(): void {
  on = false;
  try {
    localStorage.setItem(STAFF, "1");
  } catch {
    // ignore
  }
}
