# Premium payments (Dodo Payments)

> **See the Free, trial and Premium views locally:** run `npm run dev:plans` instead of `npm run dev` and open `http://127.0.0.1:5173/__preview`. Payments are on with the stand-in Dodo (`scripts/fake-dodo.mjs`), so nothing real is charged and no key is needed. The page signs you in as one of three local accounts (`preview-…@example.test`), or signs you out for the visitor view. It exists only in `scripts/dev.mjs`, never on the live site. Admins always see everything.

Premium is sold through Dodo Payments' hosted checkout as two plans: $14.99 a month or $5 a week. There is no free trial (Durga, 29 Dec 2026). Code: `server/billing/dodo.ts` (server), `src/shared/premium-plans.ts` (the plans and prices, shared by server and screens), `src/components/customer/PlanPicker.tsx` (the plan picker and checkout note on `/welcome` and `/pricing`), `src/components/customer/PlanCard.tsx` and `PremiumAction` in `src/customer/LegalPages.tsx` (screens), migration `20261219010000_billing_subscriptions.sql`.

## The plans (Durga, 23 and 26 Dec 2026)

| Plan | Price (USD, tax included) | Live product in Dodo | Setting |
| --- | --- | --- | --- |
| Monthly, picked first, "Recommended" | $14.99 every month | `pdt_0NugXI6mJKCdqB3yiHnfo`, no trial | `DODO_PAYMENTS_PRODUCT_ID_MONTHLY` |
| Weekly | $5 every week | `pdt_0NugX9yBUP4MftSJ9CZ8p`, still has its 7-day trial with trial amount $1; checkout turns it off | `DODO_PAYMENTS_PRODUCT_ID_WEEKLY` |

- Both renew until cancelled and give the same thing: the apply link of every job. See [Customer application](14-CUSTOMER-APPLICATION.md).
- Every number is in `PREMIUM_PLANS` (`src/shared/premium-plans.ts`). The homepage shows no prices and links to `/pricing` (Durga, 26 Dec 2026); `tests/seo-pages.spec.ts` fails when a price is on it. The amount charged is the one on the Dodo product, so change both together.
- **The $1 first week is off for now (Durga, 26 Dec 2026).** `WEEKLY_INTRO_ENDED_AT` in `src/shared/premium-plans.ts` holds the date it stopped. To sell it again, set it to `null`; the server, checkout, pricing page and policies follow, and the tests follow the switch.
- While it is off, every checkout sends `trial_period_days: 0`, which replaces the trial set on the product ([Create subscription](https://docs.dodopayments.com/api-reference/subscriptions/post-subscriptions): "this value overrides the trial period set in the product's price", 0 to 10000), so weekly is $5 from the first payment. Not yet seen in a real live checkout. A $1 week bought before the switch goes on as sold, because an existing subscription is never changed by us.
- How it works when it is on: it is a Dodo [paid trial](https://docs.dodopayments.com/features/subscription#paid-trials). The amount can only be set on the product, not on a checkout. An account that never had a plan sends no `trial_period_days` for weekly, so the product's own days and amount apply. A first checkout that failed doesn't count as a plan: `customer_subscriptions.started_at` (migration `20261223010000`) is set when a plan first starts and stays, because a later failed checkout overwrites the status. Every other checkout sends 0.
- `POST /api/customer/billing/checkout` takes `{"plan": "monthly"}` or `{"plan": "weekly"}`; no plan means monthly; anything else is 400 `UNKNOWN_PLAN`.
- Only these two products give Premium. A subscription to any other product is not saved, and an old record of one counts as no plan (Free, no error). If Dodo moves a customer's subscription to another product, their Premium stops.
- "About 30% cheaper than paying weekly": $5 x 52 / 12 = $21.67 a month against $14.99 is 30.8%, rounded down to a multiple of 5 (`MONTHLY_SAVING_PERCENT`).
- A customer can't switch between weekly and monthly in the app while a plan is active (409 `ALREADY_PREMIUM`): cancel, then buy the other one when the paid time ends.
- Card e-mandate ceiling (`INR_MANDATE_CEILING_PAISE`): ₹3,000.

**Order for the deploy** (steps 1 and 2 done 23 December 2026; step 3 is open):

1. Add `DODO_PAYMENTS_PRODUCT_ID_MONTHLY` and `DODO_PAYMENTS_PRODUCT_ID_WEEKLY` to `/etc/directapply/web.env`. Change nothing else there: the release live before this one still needs its single product setting, also after a rollback. Add the two lines to `dodo-live.env` on Durga's PC as well, because `push-dodo-live.ps1` replaces every `DODO_PAYMENTS_*` line on the server with the ones in that file.
2. Deploy. `release.sh` restarts the web service, which reads the new settings. If one is missing, the new release refuses to start and `release.sh` goes back to the old one.
3. When the new release is live and a rollback is no longer wanted, remove the old single product setting (`DODO_PAYMENTS_PRODUCT_ID`, no longer read) from both files, and archive the old product in Dodo.

**Still to check in Dodo:** an India checkout of the weekly plan, and that it asks for $5 today. Renewals by UPI or Indian card are debited about 48 hours after the renewal date.

## Settings (all five, or none)

| Setting | Test mode | Live mode |
| --- | --- | --- |
| `DODO_PAYMENTS_MODE` | `test` | `live` |
| `DODO_PAYMENTS_API_KEY` | Test mode → Developer → API keys | Live mode → Developer → API keys |
| `DODO_PAYMENTS_WEBHOOK_SECRET` | `whsec_…` of the test webhook endpoint | `whsec_…` of the live webhook endpoint |
| `DODO_PAYMENTS_PRODUCT_ID_MONTHLY` | not created yet | `pdt_0NugXI6mJKCdqB3yiHnfo` |
| `DODO_PAYMENTS_PRODUCT_ID_WEEKLY` | not created yet | `pdt_0NugX9yBUP4MftSJ9CZ8p` |

Live mode, done in the dashboard on 21 Dec 2026: Adaptive Currency on (it already was), UPI enabled, product imported, webhook endpoint `https://applystraight.com/api/billing/dodo/webhook` (`ep_3NmTGAmvbyEHSEmZrlrUQdwCaS7`, all event types; the app ignores the ones it doesn't use). Live key and signing secret: Durga keeps them in `%USERPROFILE%\.applystraight-secrets\dodo-live.env` on their PC (outside the repo); `push-dodo-live.ps1` in the same folder backs up `/etc/directapply/web.env`, replaces its `DODO_PAYMENTS_*` lines and restarts `directapply-web`. Pushed 21 Dec 2026 11:29 UTC; the log shows `billing.enabled mode=live`, and an unsigned POST to the webhook returns 401. API key IP allow list: 34.100.170.249 (scraper-1).

Live checkout check (21 Dec 2026, sessions created on the server, nothing paid): the exact checkout body is accepted by the live API. India opens in INR with UPI and Card. Decided by Durga the same day: tax is included in the price, never added on top ("Tax inclusive pricing" on the product). The US opens in USD with card plus Apple Pay/Google Pay. This check was made with the earlier product; the two plans have not been opened in a live checkout yet.

Return from checkout (Durga, 29 Dec 2026: the jobs home, not the profile): `/explore?billing=done`. `PaymentReturn.tsx` on that page says the payment is being confirmed while it waits for the webhook (about 30 s, without the Get Premium bar), then "Payment received" with an optional password for code-only accounts. If nothing arrived it says that Premium turns on by itself and not to pay again. Dodo adds `subscription_id`, `status` and `email` to the address; `status=failed` (also `cancelled`, `expired`) shows "Your payment didn't go through" with a link to `/pricing`, and all of it is removed from the address. `/profile?billing=done`, from checkouts opened earlier, forwards there. The billing portal still returns to `/profile#plan`, where the card scrolls itself into view. The pricing page shows "Update payment method" instead of Get Premium when a renewal failed.

- Local: put them in `.env` (gitignored). Live server: the private environment in `/etc/directapply` (each also accepts `NAME_FILE`).
- Only the mode set and the other four missing (a copied `.env.example`) = payments off. Some but not all of the four = the server refuses to start, so a half setup never reaches customers.
- Payments off: the pricing page shows "Premium checkout is coming soon" and the profile has no Plan card.

## Dodo website review (checked 21 Dec 2026)

Dodo reviews every domain against its live site before it can take payments ([Account Verification → Preparing Your Website](https://docs.dodopayments.com/miscellaneous/verification-process#preparing-your-website)). A signed-out visitor must find each of these, and the brand name, product and price must match what is entered in Dodo:

| Dodo asks for | Where it is |
| --- | --- |
| What you sell | `/terms` "The service", `/pricing`, landing page |
| Pricing with billing interval | `/pricing`: $14.99 USD billed every month, or $5 billed every week, tax included |
| Terms of Service | `/terms` |
| Privacy Policy | `/privacy` (incl. cookies and data retention) |
| Refund and Cancellation Policy | `/refund-policy`: cancel steps (Profile → Your plan → Manage billing → Dodo portal) and refunds |
| Contact route | **hello@applystraight.com** (`BUSINESS.contactEmail` in `src/customer/LegalPages.tsx`): app footer, landing footer "Contact" column, and a "Contact us" section on each policy page |
| Links on every page | App footer (`CustomerFooter` in `CustomerNavigation.tsx`) and landing page footer (`marketing-site/index.html`) |
| HTTPS | Live server; not checkable locally |

hello@applystraight.com must be a monitored inbox before review.

Dodo's list has no postal address (page read again 23 Dec 2026). The address is on the policy pages only, not on `/pricing`.

A signed-out visitor's pay button goes to `/signup?next=/pricing?plan=<id>` (encoded): after sign-up they are back on `/pricing` with the same plan picked, and skip `/welcome`.

## India and the US (Durga, 21 Dec 2026)

- Each plan's product serves every country.
- Indian buyers pay in **INR with UPI Autopay** (or an Indian card on an RBI e-mandate) through Dodo **Adaptive Currency**: Dodo shows the price in the buyer's currency from the billing country chosen on the checkout page. UPI appears only when the billing country is India and the currency is INR, and for a merchant outside India only when Adaptive Currency is on ([India payment methods](https://docs.dodopayments.com/features/payment-methods/india)).
- We don't need to know where the buyer is. If the request carries Cloudflare's `cf-ipcountry`, checkout opens with that country filled in (`billing_address.country`), and the buyer can change it. Without it, the buyer picks their country on the checkout page.
- Checkout sends `allowed_payment_method_types` = credit, debit, upi_intent, apple_pay, google_pay (Dodo shows each only where it works) and `mandate_min_amount_inr_paise` = 300000 (a ₹3,000 ceiling for Indian card e-mandates instead of Dodo's ₹15,000 default; UPI Autopay ignores it). Indian renewals are charged 48 hours after the bank's pre-debit notice (RBI rule).

## Going live (no code change)

1. In Dodo, switch to **Live mode** (after the account is approved). Create the two products in the table above: Subscription, tax category SaaS, tax included. **Turn on Adaptive Currency** (Business settings), or Indian buyers can't use UPI for the subscription.
2. Live mode → Developer → Webhooks → Add endpoint `https://applystraight.com/api/billing/dodo/webhook`, events: all `subscription.*`, `payment.succeeded` and `payment.failed`. Copy its signing secret.
3. Live mode → Developer → API keys → create a key with write access.
4. On the server set `DODO_PAYMENTS_MODE=live` and the live key, secret and both product ids; restart the web service. The log shows `billing.enabled` with `mode: live`.
5. Buy once with a real card, check the profile shows Premium, then refund it in Dodo.

Test-mode subscriptions are stored with `mode='test'` and never count as Premium in live mode.

## How it works

- `GET /api/billing/status` (public): `{enabled, mode}` for the pricing page.
- `GET /api/customer/billing`: plan (`free`/`premium`), status, renewal date, `can_manage`, plus `plans`, `intro_available` (the weekly plan's first week is $1 for this account; always false while that offer is off), `subscription.first_period` (inside a $1 week bought before the offer ended; the next charge is the first at full price) and `trial_ends_at` (the free trial's end, or null once it is over).
- **What Premium unlocks on the server:** the apply links (`server/customer/premium-access.ts`; see [Customer application](14-CUSTOMER-APPLICATION.md)).
- **No free trial (Durga, 29 Dec 2026):** accounts created from `FREE_TRIAL_ENDED_AT` (`src/shared/premium-plans.ts`) on start on the free plan. Accounts from before it keep the days they were promised: `FREE_TRIAL_DAYS` (7) from sign-up (`directapply_auth."user"."createdAt"`), or `OLD_TRIAL_DAYS` (14) for those from before 21 Dec 2026 13:00 UTC (`OLD_TRIAL_CUTOFF`, over by 4 Jan 2027). It was never a Dodo trial. The API says `plan: "free"` with a `trial_ends_at` during it, and the bottom bar counts the last 3 days.
- **Released 29 Dec 2026** (release `20261229154057-a0a2106f0f06`, live 15:47 UTC): `FREE_TRIAL_ENDED_AT` is 29 Dec 2026 16:00 UTC. All trial code, screens and tests can go 7 days after it.
- **Plan cards:** `/pricing` and `/welcome` show Monthly and Weekly side by side from 640 px, one above the other on phones (Durga, 29 Dec 2026).
- `POST /api/customer/billing/checkout`: creates a Dodo checkout session (`POST /checkouts`) with `metadata.user_id` and `metadata.mode`; returns `checkout_url`. Return URL `/explore?billing=done` (re-checks for ~30 s while the webhook arrives). 409 if already Premium.
- `POST /api/customer/billing/portal`: Dodo customer portal link (cancel, change card or UPI, invoices).
- `POST /api/customer/billing/cancel` and `/resume` (21 Dec 2026): cancel at the end of the paid month, or keep a plan whose cancellation is scheduled (`PATCH /subscriptions/{id}` `cancel_at_next_billing_date`). Both answer with the new summary. Profile → Your plan shows "Cancel Premium" (with a confirm step) and "Keep Premium". Premium stays on until the period ends.
- `failed` means a subscription that never started (Dodo: "Subscription creation fails during mandate creation"). The account is Free and can buy again.
- Failed renewal: Dodo moves the plan to `on_hold` (webhooks `payment.failed`, `subscription.on_hold`). Premium pauses, the summary has `payment_problem: true`, and the Plan card says "Premium (paused)" with **Update payment method** (customer portal). A new checkout is refused with 409 `PAYMENT_PROBLEM`, so nobody pays twice. When the payment goes through, `payment.succeeded` or `subscription.active` turns Premium back on.
- Refunds are made in the Dodo dashboard. A refund alone does not end the plan; cancel the subscription there too, and the `subscription.cancelled` webhook ends Premium.
- `POST /api/billing/dodo/webhook`: Standard Webhooks signature (HMAC-SHA256 over `id.timestamp.body`, 5-minute tolerance), each `webhook-id` handled once (`billing_webhook_events`). For subscription events and `payment.succeeded` it reads the subscription from Dodo (`GET /subscriptions/{id}`) and stores it in `customer_subscriptions` (one row per user and mode; an older event never overwrites a newer one). If Dodo can't be read, it answers 502 and Dodo retries.
- Premium = status `active`, or `cancelled`/`past_due` until the paid period ends.

## Tests

`tests/billing.spec.ts` (desktop and phone). The test server uses `scripts/fake-dodo.mjs` instead of Dodo and signs webhooks with a fixed test secret. Covers: status, sign-in required, pricing buttons, checkout redirect, forged and stale signatures (401), signed activation, duplicate delivery, profile Plan card, second checkout refused (409), portal, failed read → 502 and retry. Since 21 Dec it also covers the India checkout (country, UPI, mandate ceiling), cancel with a confirm step, keep Premium, failed renewal → paused with Update payment method and checkout refused, recovery, and a plan that ended → can buy again (weekly at $5, no second $1 week). Also: the $1 week and its first renewal, and that another product, or none, never gives Premium. In tests only, `scripts/dev.mjs` serves `/__fake-dodo/…` to change a stand-in subscription and read the last checkout.

Dodo test cards: `4242 4242 4242 4242`, expiry 06/32, CVV 123 (success); `4000 0000 0000 0002` (declined).
