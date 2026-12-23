# Premium payments (Dodo Payments)

Premium is sold through Dodo Payments' hosted checkout as one plan, $19 a month. Code: `server/billing/dodo.ts` (server), `src/shared/premium-plans.ts` (the price, shared by server and screens), `src/components/customer/PlanPrice.tsx` (the price and checkout note on `/welcome` and `/pricing`), `src/components/customer/PlanCard.tsx` and `PremiumAction` in `src/customer/LegalPages.tsx` (screens), migration `20261219010000_billing_subscriptions.sql`.

## The plan (Durga, 22 Dec 2026)

One plan: **$19 a month**, USD, tax included, renews until cancelled. It replaces the week, month and 3-month plans of 21 December, which never went live, and the live $9 plan.

- Product: `DODO_PAYMENTS_PRODUCT_ID`. No discount codes and no other product settings.
- `POST /api/customer/billing/checkout` takes `{"plan": "monthly"}` or no plan; anything else is 400 `UNKNOWN_PLAN`.
- `subscription.plan` is `monthly` only when the stored product is the current one, else null. A person on an earlier product keeps Premium and sees no price, because theirs differs.
- Card e-mandate ceiling (`INR_MANDATE_CEILING_PAISE`): ₹3,000.
- The first checkout of an account starts with 7 free days (kept by Durga, 23 Dec 2026). The number is `PREMIUM_TRIAL_DAYS` in `src/shared/premium-plans.ts`; the homepage (`marketing-site/index.html`) has it as plain text.
- What Premium gives: the apply link in a job's first 2 days. See [Customer application](14-CUSTOMER-APPLICATION.md).

**To do in Dodo before deploy** (not done from here): the amount charged is the Dodo product's price, not the one in this code. The live product `pdt_0NuYrilDC8UnwRFVqE29I` is still $9. Durga (22 December 2026): change that existing product to $19, don't create a new one, so `DODO_PAYMENTS_PRODUCT_ID` stays the same. Change it at the same time as the deploy so the site and checkout show one price. Before changing it, check for people already subscribed at $9: subscriptions are matched by product id, so the app would show them the $19 plan.

## Settings (all four, or none)

| Setting | Test mode | Live mode |
| --- | --- | --- |
| `DODO_PAYMENTS_MODE` | `test` | `live` |
| `DODO_PAYMENTS_API_KEY` | Test mode → Developer → API keys | Live mode → Developer → API keys |
| `DODO_PAYMENTS_WEBHOOK_SECRET` | `whsec_…` of the test webhook endpoint | `whsec_…` of the live webhook endpoint |
| `DODO_PAYMENTS_PRODUCT_ID` | `pdt_0NuN6ORSNdVKVQcPwYlxx` (ApplyStraight Premium, created 19 Dec 2026) | `pdt_0NuYrilDC8UnwRFVqE29I` (imported from test mode, 21 Dec 2026) |

Live mode, done in the dashboard on 21 Dec 2026: Adaptive Currency on (it already was), UPI enabled, product imported, webhook endpoint `https://applystraight.com/api/billing/dodo/webhook` (`ep_3NmTGAmvbyEHSEmZrlrUQdwCaS7`, all event types; the app ignores the ones it doesn't use). Live key and signing secret: Durga keeps them in `%USERPROFILE%\.applystraight-secrets\dodo-live.env` on their PC (outside the repo); `push-dodo-live.ps1` in the same folder backs up `/etc/directapply/web.env`, replaces its `DODO_PAYMENTS_*` lines and restarts `directapply-web`. Pushed 21 Dec 2026 11:29 UTC; the log shows `billing.enabled mode=live`, and an unsigned POST to the webhook returns 401. API key IP allow list: 34.100.170.249 (scraper-1).

Live checkout check (21 Dec 2026, sessions created on the server, nothing paid): the exact checkout body is accepted by the live API. India opens in INR with UPI and Card. Decided by Durga the same day: tax is included in the $9, never added on top. The live product has "Tax inclusive pricing" on, so India now totals ₹864.94 a month (₹733.01 + GST ₹131.93) and the US $9.00 (sales tax incl.). The test-mode product was not changed. US opens in USD: $9.00, sales tax $0.00, card plus Apple Pay/Google Pay.

Return from checkout: the plan card hides Go Premium while it waits for the webhook (about 30 s), then says "Payment received", or, if nothing arrived, that Premium turns on by itself and not to pay again. The card scrolls itself into view on `/profile#plan`. The pricing page shows "Update payment method" instead of Go Premium when a renewal failed.

- Local: put them in `.env` (gitignored). Live server: the private environment in `/etc/directapply` (each also accepts `NAME_FILE`).
- Only the mode set and the other three missing (a copied `.env.example`) = payments off. Some but not all of the three = the server refuses to start, so a half setup never reaches customers.
- Payments off: the pricing page shows "Premium checkout is coming soon" and the profile has no Plan card.

## Dodo website review (checked 21 Dec 2026)

Dodo reviews every domain against its live site before it can take payments ([Account Verification → Preparing Your Website](https://docs.dodopayments.com/miscellaneous/verification-process#preparing-your-website)). A signed-out visitor must find each of these, and the brand name, product and price must match what is entered in Dodo:

| Dodo asks for | Where it is |
| --- | --- |
| What you sell | `/terms` "The service", `/pricing`, landing page |
| Pricing with billing interval | `/pricing`: $19 USD per month, tax included, billed monthly, 7-day free trial started at checkout |
| Terms of Service | `/terms` |
| Privacy Policy | `/privacy` (incl. cookies and data retention) |
| Refund and Cancellation Policy | `/refund-policy`: cancel steps (Profile → Your plan → Manage billing → Dodo portal) and refunds |
| Contact route | **hello@applystraight.com** (`BUSINESS.contactEmail` in `src/customer/LegalPages.tsx`): app footer, landing footer "Contact" column, and a "Contact us" section on each policy page |
| Links on every page | App footer (`CustomerFooter` in `CustomerNavigation.tsx`) and landing page footer (`marketing-site/index.html`) |
| HTTPS | Live server; not checkable locally |

hello@applystraight.com must be a monitored inbox before review.

## One price, India and the US (Durga, 21 Dec 2026)

- ~~One plan: $9 a month~~ (replaced by the three plans above, 21 Dec 2026). Each plan's product serves every country.
- Indian buyers pay in **INR with UPI Autopay** (or an Indian card on an RBI e-mandate) through Dodo **Adaptive Currency**: Dodo shows the price in the buyer's currency from the billing country chosen on the checkout page. UPI appears only when the billing country is India and the currency is INR, and for a merchant outside India only when Adaptive Currency is on ([India payment methods](https://docs.dodopayments.com/features/payment-methods/india)).
- We don't need to know where the buyer is. If the request carries Cloudflare's `cf-ipcountry`, checkout opens with that country filled in (`billing_address.country`), and the buyer can change it. Without it, the buyer picks their country on the checkout page.
- Checkout sends `allowed_payment_method_types` = credit, debit, upi_intent, apple_pay, google_pay (Dodo shows each only where it works) and `mandate_min_amount_inr_paise` = 200000 (a ₹2,000 ceiling for Indian card e-mandates instead of Dodo's ₹15,000 default; UPI Autopay ignores it). Indian renewals are charged 48 hours after the bank's pre-debit notice (RBI rule).

## Going live (no code change)

1. In Dodo, switch to **Live mode** (after the account is approved). Create the product "ApplyStraight Premium": Subscription, $9 USD every 1 month, tax category SaaS, tax not included. **Turn on Adaptive Currency** (Business settings), or Indian buyers can't use UPI for the subscription.
2. Live mode → Developer → Webhooks → Add endpoint `https://applystraight.com/api/billing/dodo/webhook`, events: all `subscription.*`, `payment.succeeded` and `payment.failed`. Copy its signing secret.
3. Live mode → Developer → API keys → create a key with write access.
4. On the server set `DODO_PAYMENTS_MODE=live` and the live key, secret and product id; restart the web service. The log shows `billing.enabled` with `mode: live`.
5. Buy once with a real card, check the profile shows Premium, then refund it in Dodo.

Test-mode subscriptions are stored with `mode='test'` and never count as Premium in live mode.

## How it works

- `GET /api/billing/status` (public): `{enabled, mode}` for the pricing page.
- `GET /api/customer/billing`: plan (`free`/`premium`), status, renewal date, `can_manage`, plus `trial_days` (7), `trial_available` (no plan yet in this mode, so checkout starts the trial), `subscription.trialing` (inside the 7 free days) and `trial_ends_at` (old no-card trial only: accounts created before 21 Dec 2026 13:00 UTC, sign-up + 14 days; otherwise null).
- **What Premium unlocks on the server:** company and apply link in every job API response (`server/customer/premium-access.ts`; see [Customer application](14-CUSTOMER-APPLICATION.md)).
- **Free trial at checkout (Durga, 21 Dec 2026 morning; off the same evening with the plan picker; back on 23 Dec 2026):** "7 days free trial no other option". The first checkout of an account (no `customer_subscriptions` row in this mode) sends `subscription_data: { trial_period_days: 7 }`; the card or UPI mandate is taken at checkout, nothing is due that day, and the plan's price is charged when the 7 days end unless cancelled. Later checkouts send `trial_period_days: 0`, so a trial set on the Dodo product cannot give a returning customer more free days. New accounts without a plan see nothing unlocked.
- **Old free trial (Durga, 19 Dec 2026), kept only for accounts created before 21 Dec 2026 13:00 UTC (`NO_CARD_TRIAL_CUTOFF`):** every new account gets Premium access for 14 days from sign-up (`directapply_auth."user"."createdAt"`), with no card and nothing charged at the end. It is not a Dodo trial; Dodo is only used when the person chooses Premium. `FREE_TRIAL_DAYS` in `server/billing/dodo.ts`. Accounts created more than 14 days before payments are switched on get no trial.
- `POST /api/customer/billing/checkout`: creates a Dodo checkout session (`POST /checkouts`) with `metadata.user_id` and `metadata.mode`; returns `checkout_url`. Return URL `/profile?billing=done#plan` (the Plan card re-checks for ~30 s while the webhook arrives). 409 if already Premium.
- `POST /api/customer/billing/portal`: Dodo customer portal link (cancel, change card or UPI, invoices).
- `POST /api/customer/billing/cancel` and `/resume` (21 Dec 2026): cancel at the end of the paid month, or keep a plan whose cancellation is scheduled (`PATCH /subscriptions/{id}` `cancel_at_next_billing_date`). Both answer with the new summary. Profile → Your plan shows "Cancel Premium" (with a confirm step) and "Keep Premium". Premium stays on until the period ends.
- Failed renewal: Dodo moves the plan to `on_hold` (webhooks `payment.failed`, `subscription.on_hold`). Premium pauses, the summary has `payment_problem: true`, and the Plan card says "Premium (paused)" with **Update payment method** (customer portal). A new checkout is refused with 409 `PAYMENT_PROBLEM`, so nobody pays twice. When the payment goes through, `payment.succeeded` or `subscription.active` turns Premium back on.
- Refunds are made in the Dodo dashboard. A refund alone does not end the plan; cancel the subscription there too, and the `subscription.cancelled` webhook ends Premium.
- `POST /api/billing/dodo/webhook`: Standard Webhooks signature (HMAC-SHA256 over `id.timestamp.body`, 5-minute tolerance), each `webhook-id` handled once (`billing_webhook_events`). For subscription events and `payment.succeeded` it reads the subscription from Dodo (`GET /subscriptions/{id}`) and stores it in `customer_subscriptions` (one row per user and mode; an older event never overwrites a newer one). If Dodo can't be read, it answers 502 and Dodo retries.
- Premium = status `active`, or `cancelled`/`past_due` until the paid period ends.
- Premium unlocks the company and apply link of every job (see above).

## Tests

`tests/billing.spec.ts` (desktop and phone). The test server uses `scripts/fake-dodo.mjs` instead of Dodo and signs webhooks with a fixed test secret. Covers: status, sign-in required, pricing buttons, checkout redirect, forged and stale signatures (401), signed activation, duplicate delivery, profile Plan card, second checkout refused (409), portal, failed read → 502 and retry. Since 21 Dec it also covers the India checkout (country, UPI, mandate ceiling), cancel with a confirm step, keep Premium, failed renewal → paused with Update payment method and checkout refused, recovery, and a plan that ended → can buy again. In tests only, `scripts/dev.mjs` serves `/__fake-dodo/…` to change a stand-in subscription and read the last checkout.

Dodo test cards: `4242 4242 4242 4242`, expiry 06/32, CVV 123 (success); `4000 0000 0000 0002` (declined).
