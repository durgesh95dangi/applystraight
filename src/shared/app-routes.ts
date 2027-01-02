/**
 * Every address the React app has a screen for, outside /admin. The server
 * answers anything else with a real 404 instead of the empty app page.
 *
 * Add a route here when you add one to src/App.tsx or
 * src/customer/CustomerApp.tsx; tests/seo-pages.spec.ts reads both files and
 * fails when one is missing.
 */

/** src/App.tsx. Upper and lower case both open, as in the router. */
export const ACCOUNT_ROUTES = [
  "/login",
  "/login/password",
  "/signup",
  "/verify",
  "/set-password",
  "/forgot-password",
  "/forgot",
  "/reset-password",
  "/auth/sign-in",
  "/auth/sign-up",
  "/auth/forgot-password",
  "/auth/resend",
  "/auth/callback",
  "/auth/reset-password",
  "/account",
  "/account/change-password",
  "/design-system",
];

/** src/customer/CustomerApp.tsx, without the pages for search engines. */
export const CUSTOMER_ROUTES = [
  "/onboarding",
  "/onboarding/name",
  "/onboarding/role",
  "/onboarding/password",
  "/onboarding/preferences",
  "/onboarding/matches",
  "/welcome",
  "/home",
  "/profile",
  "/profile/edit",
  "/profile/preferences",
  "/profile/settings",
  "/saved",
];

const ACCOUNT = new Set(ACCOUNT_ROUTES);
const CUSTOMER = new Set(CUSTOMER_ROUTES);

/**
 * Screens for one person (sign-in, onboarding, profile). They work, and stay
 * out of search engines. "/" is one when the homepage file is missing.
 */
export function isPrivateAppPath(path: string): boolean {
  return path === "/" || CUSTOMER.has(path) || ACCOUNT.has(path.toLowerCase());
}
