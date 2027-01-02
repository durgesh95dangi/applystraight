# Product analytics (PostHog)

PostHog is the only analytics tool since 2 January 2027 (Durga: "remove the cookie question and the cookies themselves", "no permission needed", "use PostHog only, in its cookieless mode, served from our own domain"). Google Analytics, Tag Manager, the cookie question and screen recordings are gone.

**Status:** built and tested locally on branch `feature/posthog-cookieless`, based on the live release `188067b`. Not live until released.

## How it works

- [src/lib/analytics.ts](../src/lib/analytics.ts) starts PostHog on every page for every visitor, with no question. The app starts it in [src/main.tsx](../src/main.tsx); the homepage and the public pages load [src/site-analytics.ts](../src/site-analytics.ts) as `/site.js` (fixed name, [vite.config.ts](../vite.config.ts)).
- `cookieless_mode: "always"`: nothing is saved in the browser. PostHog tells people apart with a code made from the IP address, browser name and site, with a secret that changes every day.
- Sent: a page view for each page and each route change in the app, page leaves, and the product events below. Page views carry the referrer (`$referrer`, `$referring_domain`) and UTM tags (`utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`). Each event goes out at once (no batching), so someone who leaves right away is counted.
- Off: recordings, click capture, heatmaps, surveys, feature flags, and linking to an account. No event carries an account id, name or email. A one-time `token` in an address is replaced by `hidden`.
- Not counted: `/admin`, and browsers where an admin signed in to the customer app (`localStorage` `as-google-off`, the old name kept so they stay marked). PostHog also drops browsers that look automated.
- On each page load, `_ga…`, `ph_…` and `as-consent` left by the earlier setup are deleted.

## Our own address (reverse proxy)

[server/event-proxy.ts](../server/event-proxy.ts) takes `POST /api/s/i/v0/e/` and `/api/s/e/` and passes them to `https://us.i.posthog.com` (project 829188, US Cloud).

- It passes on the body, content type, browser name and the visitor's IP address (`X-Forwarded-For`): the daily code needs the last two. Cookies and all other headers are dropped, so the sign-in cookie never reaches PostHog.
- The IP address is `cf-connecting-ip`, set by `server/web-runtime.mjs`. It needs `TRUST_PROXY_HOST` (live: `localhost`, Caddy); without it everyone looks like one address.
- Limits: 1 MB a request, 600 requests a minute per address. Any other path is 404.
- Names avoid "analytics", "tracking" and "posthog", which blockers look for. A blocker can still add our address to its list.

## Settings

| Name | Where | Notes |
| --- | --- | --- |
| `VITE_POSTHOG_KEY` | `.env` (local); `/etc/directapply/build.env` (live) | PostHog **project** key (`phc_…`). Public by design: it ends up in the browser bundle. Never a personal API key. Without it analytics is off. |
| "Enable cookieless tracking" | PostHog, Settings, Project, Web analytics | **Must be on, or PostHog drops every event.** |

- The key is a **build-time** value (Vite). [scripts/deploy/release.sh](../scripts/deploy/release.sh) reads only this name. `VITE_POSTHOG_HOST` is no longer used.
- Tests use the made-up key `phc_test` and their server drops events; QA and the plan preview blank the key.
- Every event carries `app_env` = `local` or `production`; filter `app_env = production` in PostHog.

## Reading the numbers

- The same person is a new visitor each day, so weekly and monthly visitor totals are too high. Use visitors per day, and page views.
- People on one network with the same browser version count as one.
- No country or city: PostHog removes the IP address before it looks up places.
- Our pages send `Referrer-Policy: no-referrer`, so the second page of a visit shows no referrer. Use the entry page or session source in Web Analytics.

Tests: `tests/page-views.spec.ts`, `npm run test:event-proxy`.

## Events

| Event | Where | Properties |
| --- | --- | --- |
| Onboarding funnel (`signup_viewed`, `code_sent` is server-only, `code_verified`, `name_completed`, `role_selected`, `preferences_*`, `first_results_viewed`, …) | mirrored from `track()` in [onboarding-analytics.ts](../src/lib/onboarding-analytics.ts) | same as the database funnel ([public.onboarding_events](DATABASE-REFERENCE/public.onboarding_events.md)) |
| `signed_in` | `/login` password sign-in | `method` |
| `signed_out` | customer sign-out | |
| `app_visit` | once per browser tab session of a signed-in customer (any sign-in method, or a kept session) | `onboarding_next` |
| `job_viewed` | job detail page or panel loaded | `job_id`, `job_title`, `company_name`, `available`, `view` (page/panel) |
| `apply_clicked` | "Apply directly" to the company site (`trackJobApplyClick`) | `job_id`, `job_title`, `company_name`, `source` |
| `job_marked_not_relevant` | job card flag | `job_id`, `role_id` |
| `job_searched` | Explore when the search text changes | `query` (≤100 chars), `signed_in` |
| `premium_plans_opened` | Get Premium outside the pricing page; it opens `/pricing` | `from` (`profile`, `unlock_bar`, `job_detail`) |
| `premium_checkout_started` | The pay button on `/pricing` and the `/welcome` paywall | `from` (`pricing`, `onboarding`), `plan` (`monthly`, `weekly`) |
| `paywall_viewed` | `/welcome` loaded its count and plan | `from`, `jobs_total`, `checkout_enabled`, `plan`, `trial_days_left` |
| `paywall_skipped` | "Not now, show me my jobs" on `/welcome` | `from` |
| `premium_started` | jobs home (`/explore`) after checkout, once Premium shows | `mode` |
| `billing_portal_opened` | Manage billing | |

The database funnel event `job_apply_clicked` (a "View job" click on Explore) is not mirrored; PostHog's `job_viewed` covers it.
