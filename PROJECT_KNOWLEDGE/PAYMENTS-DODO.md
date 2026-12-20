# Premium payments (Dodo Payments)

Premium ($9/month) is sold through Dodo Payments' hosted checkout. Code: `server/billing/dodo.ts` (server), `src/components/customer/PlanCard.tsx` and `PremiumAction` in `src/customer/LegalPages.tsx` (screens), migration `20261219010000_billing_subscriptions.sql`.

## Settings (all four, or none)

| Setting | Test mode | Live mode |
| --- | --- | --- |
| `DODO_PAYMENTS_MODE` | `test` | `live` |
| `DODO_PAYMENTS_API_KEY` | Test mode → Developer → API keys | Live mode → Developer → API keys |
| `DODO_PAYMENTS_WEBHOOK_SECRET` | `whsec_…` of the test webhook endpoint | `whsec_…` of the live webhook endpoint |
| `DODO_PAYMENTS_PRODUCT_ID` | `pdt_0NuN6ORSNdVKVQcPwYlxx` (ApplyStraight Premium, created 19 Dec 2026) | Create the same product in Live mode |

- Local: put them in `.env` (gitignored). Live server: the private environment in `/etc/directapply` (each also accepts `NAME_FILE`).
- Only the mode set and the other three missing (a copied `.env.example`) = payments off. Some but not all of the three = the server refuses to start, so a half setup never reaches customers.
- Payments off: the pricing page shows "Premium checkout is coming soon" and the profile has no Plan card.

## Dodo website review (checked 21 Dec 2026)

Dodo reviews every domain against its live site before it can take payments ([Account Verification → Preparing Your Website](https://docs.dodopayments.com/miscellaneous/verification-process#preparing-your-website)). A signed-out visitor must find each of these, and the brand name, product and price must match what is entered in Dodo:

| Dodo asks for | Where it is |
| --- | --- |
| What you sell | `/terms` "The service", `/pricing`, landing page |
| Pricing with billing interval | `/pricing`: $9 USD per month, billed monthly, 14-day free trial, no card |
| Terms of Service | `/terms` |
| Privacy Policy | `/privacy` (incl. cookies and data retention) |
| Refund and Cancellation Policy | `/refund-policy`: cancel steps (Profile → Your plan → Manage billing → Dodo portal) and refunds |
| Contact route | **hello@applystraight.com** (`BUSINESS.contactEmail` in `src/customer/LegalPages.tsx`): app footer, landing footer "Contact" column, and a "Contact us" section on each policy page |
| Links on every page | App footer (`CustomerFooter` in `CustomerNavigation.tsx`) and landing page footer (`marketing-site/index.html`) |
| HTTPS | Live server; not checkable locally |

hello@applystraight.com must be a monitored inbox before review.

## Going live (no code change)

1. In Dodo, switch to **Live mode** (after the account is approved). Create the product "ApplyStraight Premium": Subscription, $9 USD every 1 month, tax category SaaS, tax not included.
2. Live mode → Developer → Webhooks → Add endpoint `https://applystraight.com/api/billing/dodo/webhook`, events: all `subscription.*` and `payment.succeeded`. Copy its signing secret.
3. Live mode → Developer → API keys → create a key with write access.
4. On the server set `DODO_PAYMENTS_MODE=live` and the live key, secret and product id; restart the web service. The log shows `billing.enabled` with `mode: live`.
5. Buy once with a real card, check the profile shows Premium, then refund it in Dodo.

Test-mode subscriptions are stored with `mode='test'` and never count as Premium in live mode.

## How it works

- `GET /api/billing/status` (public): `{enabled, mode}` for the pricing page.
- `GET /api/customer/billing`: plan (`free`/`premium`), status, renewal date, `can_manage`, plus `trial_days` (14) and `trial_ends_at` (sign-up time + 14 days while it is in the future and the account is not Premium; otherwise null; only while payments are on).
- **What Premium unlocks on the server:** company and apply link in every job API response (`server/customer/premium-access.ts`; see [Customer application](14-CUSTOMER-APPLICATION.md)).
- **Free trial (Durga, 19 Dec 2026):** every new account gets Premium access for 14 days from sign-up (`directapply_auth."user"."createdAt"`), with no card and nothing charged at the end. It is not a Dodo trial; Dodo is only used when the person chooses Premium. `FREE_TRIAL_DAYS` in `server/billing/dodo.ts` and `src/customer/LegalPages.tsx`. Accounts created more than 14 days before payments are switched on get no trial.
- `POST /api/customer/billing/checkout`: creates a Dodo checkout session (`POST /checkouts`) with `metadata.user_id` and `metadata.mode`; returns `checkout_url`. Return URL `/profile?billing=done#plan` (the Plan card re-checks for ~30 s while the webhook arrives). 409 if already Premium.
- `POST /api/customer/billing/portal`: Dodo customer portal link (cancel, change card, invoices).
- `POST /api/billing/dodo/webhook`: Standard Webhooks signature (HMAC-SHA256 over `id.timestamp.body`, 5-minute tolerance), each `webhook-id` handled once (`billing_webhook_events`). For subscription events and `payment.succeeded` it reads the subscription from Dodo (`GET /subscriptions/{id}`) and stores it in `customer_subscriptions` (one row per user and mode; an older event never overwrites a newer one). If Dodo can't be read, it answers 502 and Dodo retries.
- Premium = status `active`, or `cancelled`/`past_due` until the paid period ends.
- Premium does not unlock any feature yet; it is recorded and shown only.

## Tests

`tests/billing.spec.ts` (desktop and phone). The test server uses `scripts/fake-dodo.mjs` instead of Dodo and signs webhooks with a fixed test secret. Covers: status, sign-in required, pricing buttons, checkout redirect, forged and stale signatures (401), signed activation, duplicate delivery, profile Plan card, second checkout refused (409), portal, failed read → 502 and retry.

Dodo test cards: `4242 4242 4242 4242`, expiry 06/32, CVV 123 (success); `4000 0000 0000 0002` (declined).
