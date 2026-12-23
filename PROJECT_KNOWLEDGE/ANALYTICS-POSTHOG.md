# Product analytics (PostHog)

Added 19 December 2026. Code: [src/lib/analytics.ts](../src/lib/analytics.ts), started in [src/main.tsx](../src/main.tsx).

## Settings

| Name | Where | Notes |
| --- | --- | --- |
| `VITE_POSTHOG_KEY` | `.env` (local); `/etc/directapply/build.env` (live) | PostHog **project** key (`phc_…`). Public by design: it ends up in the browser bundle. Never a personal API key. |
| `VITE_POSTHOG_HOST` | same | `https://us.i.posthog.com` (project 829188 is in PostHog US Cloud). |

- These are **build-time** values (Vite). On the live server, [scripts/deploy/release.sh](../scripts/deploy/release.sh) reads only these two names from `/etc/directapply/build.env` and passes them to `npm run build`. Without the file, the live build has no key and analytics stays off.
- Tests and QA (`scripts/dev.mjs --test` / `--qa-live`) blank the key, so they never send events.
- Every event carries `app_env` = `local` or `production`; filter `app_env = production` in PostHog.

## Behaviour

- Off when there is no key. Never starts on `/admin/*`, drops any event while on an admin path, and opts the browser out if an admin signs in to the customer app.
- Page views on every route change (`capture_pageview: "history_change"`), page leave, autocapture of clicks.
- People: `person_profiles: "identified_only"`. Signed-in customers are identified by `profile.user_id` only (traits: `role`, `onboarding_next`, `roles_saved`); never email or name. Sign-out calls `posthog.reset()`.
- Session replay: all inputs masked; any element with `data-private` is masked (profile name and email, account menu, verify screen email, home greeting).
- Storage: `localStorage+cookie` (PostHog's first-party cookie). Starts only after a yes to the [cookie question](ANALYTICS-GOOGLE.md); someone who signed in before saying yes is linked at that moment.
- `public/_headers` (Cloudflare path) CSP allows `us.i.posthog.com` and `us-assets.i.posthog.com`. The Node runtime sends no CSP.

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
| `weekly_count_viewed` | Sign-up screen shows "We found N … jobs this week" to a visitor who answered the questions | `jobs_this_week` |
| `paywall_viewed` | `/welcome` loaded its count and plan | `from`, `jobs_this_week`, `checkout_enabled`, `plan`, `trial_days_left` |
| `paywall_skipped` | "Not now, show me my jobs" on `/welcome` | `from` |
| `premium_started` | profile after checkout, once Premium shows | `mode` |
| `billing_portal_opened` | Manage billing | |

The database funnel event `job_apply_clicked` (a "View job" click on Explore) is not mirrored; PostHog's `job_viewed` covers it.
