# Authentication and security

[server/auth.ts](../server/auth.ts) createApi configures Better Auth 1.7.29, the Admin role plugin, Kysely PostgreSQL identity schema, forced user role on signup, required email verification and reset/session behavior. [server/authorization.ts](../server/authorization.ts) createAuthorization provides requireAuth and requireAdmin. It reads the signed session and then joins current session/user rows on each protected call with cookie caching disabled.

## Customer email codes and Google

The Better Auth `emailOTP` plugin handles customer sign-up (email confirmation at `/signup` → `/verify`). Customers sign in at `/login` with a password, an email code ("Email me a code", 2 Jan 2027) or Google. Codes are 6 digits, stored hashed in `directapply_auth.verification`, and valid for 10 minutes. A new code replaces the old one (`resendStrategy: "rotate"`), 5 wrong guesses end a code, and a used code is consumed. Only `type: "sign-in"` codes are sent. The plugin's password-reset, email-change, verify-email and check-code endpoints return 404 from the before hook. Send limits use the shared `directapply_auth."rateLimit"` table: one code per email per 60 s (`RESEND_TOO_SOON`), 5 per email per hour and 20 per IP per hour (`RATE_LIMITED`, audited as `auth.code_rate_limited`). Better Auth also caps each IP at 5 sends and 10 sign-in attempts a minute. Google uses `socialProviders.google` (openid, email, profile) with account linking to a same-email user. It is off unless both Google env values are set, and `/api/auth-options` tells the UI. Admin password sign-in (`/admin/login`, `/auth/*`) is unchanged.

The per-IP limit uses the connection address: the local runtimes overwrite any client-sent `cf-connecting-ip` header with the socket address (scripts/dev.mjs, server/web-runtime.mjs), so a client cannot dodge it by sending its own header (checked in tests/onboarding.spec.ts). The verification-link and password-reset screens (`/auth/callback`, `/reset-password`, `/auth/reset-password`, change password) return to `/auth/sign-in`, except the customer reset (`/reset-password`), which returns to `/login?updated=1`. Funnel events (`POST /api/events`, `public.onboarding_events`) store no email or code; see [public.onboarding_events](DATABASE-REFERENCE/public.onboarding_events.md).

### Customer password (required in first onboarding, 16 Dec 2026)

An email-code account sets a password as step 4 of first onboarding (`/onboarding/password`); the finishing step is refused (409 `PASSWORD_FIRST`) until it does. Google and admin accounts are not asked, and finished accounts are never asked again. `POST /api/customer/password` calls Better Auth `setPassword` (server-only) and refuses if a credential password already exists; `GET` returns `{ has_password }`. Older code accounts can still add one from Settings (`/set-password`). Customers sign in with it at `/login` (standard email + password form; `/login/password` redirects there). Older accounts without a password use "Forgot password?" on `/login`. Audited as `auth.password_set`.

## Administrators stay out of the customer site (29 Dec 2026)

While an administrator is signed in, the homepage and every customer page (jobs, companies, profile, sign-in, pricing, policies) answer with a redirect to `/admin/dashboard`, before any page is sent (`adminHomeRedirect` in `server/admin-home.ts`, used by `server/web-runtime.mjs` and `scripts/dev.mjs`). The password and email-link pages stay open. `CustomerApp.tsx` does the same for links followed inside the app. To see the site as a customer, use a private window. Test: `tests/admin-home.spec.ts`.

## Only one administrator (28 Dec 2026)

`directapply_auth.only_admin` holds the one email that may be an administrator. A database trigger refuses the role for every other account, whoever asks: the website, `scripts/admin-role.mjs` or SQL. The website's logins can't read or change that row; only the database owner can. While the table is empty (development, tests) any number of administrators is allowed. To move to another email: update the row, give the new account the role, let it sign in, then take the role from the old one. Test: `npm run test:only-admin`.

## Administrator password reset (28 Dec 2026)

`/forgot` (not linked from any page, at Durga's request) asks for the email and, from the emailed link, for the new password; then it returns to `/admin/login`. The reset email of an administrator links to `/forgot`, all others to `/auth/reset-password`. Two-step verification was built on 27 December and taken out the next day, before any release ("for now").

## Session and mutation policy

- Customers stay signed in for 365 days after their last visit (renewed at most once a day; Durga, 2 Jan 2027). An administrator away for 7 days signs in again (`ADMIN_IDLE_DAYS` in `authorization.ts`; old administrator sessions are deleted before they can be renewed). Signing out, a password reset and closing the account still end sessions; revoked/expired/impersonated sessions fail live checks.
- Email verification is required. Current unexpired bans and unverified identities are denied.
- HttpOnly, SameSite=Lax cookies are configured; Secure is enabled for an HTTPS canonical origin.
- Mutating protected requests require exact canonical Origin. Better Auth's CSRF/origin checks are enabled.
- Sign-in is limited to five attempts per ten seconds; signup ten per minute; verification/reset requests three per minute. Additional domain operation limits are in their handlers and database rate-limit rows.
- Signup and update hooks reject role/ban-field privilege escalation. The Better Auth Admin plugin's account-operation endpoints are explicitly blocked in both HTTP dispatch and server API hooks; trusted application user management uses its own guarded service.

## Authorization matrix

| Actor | Public jobs/companies | Own preferences/bookmarks | Administrator routes/APIs | Queue/source writes |
| --- | --- | --- | --- | --- |
| Guest | Eligible public projection | No; session inspection returns guest state | Denied or login redirect | No |
| Verified customer | Eligible public projection | Own records only | 403 | No |
| Verified administrator | Public projection and authorized admin views | Not authority to browse arbitrary private customer state | Current role, Origin and operation validation | Through guarded services only |
| Background worker | No browser login required | No unrelated customer access | No browser permission inferred from database role | Dedicated directapply_worker privileges and fenced operations |
| Scheduler | Same private worker boundary | No unrelated customer access | Not a web administrator | Eligible durable task creation, locks and heartbeat |

## Administrator creation and recovery

The trusted operator uses scripts/admin-role.mjs with private owner/role-manager access. First inspect by email or UUID, then confirm the exact UUID/email for role assignment. Never create a public default password or grant roles from client-controlled profile input. User management protects the last usable administrator; investigate recovery with authorized infrastructure access and audit the operation. Mail/reset delivery still requires verified production credentials/domain.

## Input and data protections

Parameterized queries, explicit validators, optimistic versions, database constraints/write guards, safe HTML sanitization and public projections are the existing controls. requestAtsJson rejects arbitrary hosts, private-network endpoint substitution and redirects. CSV export handles formula injection; uploads are bounded. secureResponse sets no-store, Vary Cookie, nosniff, DENY framing, referrer and capability policy. The complete behavior is defined by source/tests, not a claim of an independent penetration test or legal certification.

Two-factor authentication remains intentionally absent. Production gateway/origin-bypass, external alert delivery, disaster recovery, deployment secrets and full security release review remain unverified. The standalone Node smoke check now verifies that a role change revokes the existing session (401) and that a fresh administrator sign-in is required. The old expected-200 assertion was a fixture error; session revocation remains enforced. Public active company profiles are intentional safe projections, including for anonymous UUID lookup; see the [contract review](QA-REPORTS/COMPANY-DETAIL-CONTRACT.md). Never weaken authorization to make a test pass.


```mermaid
flowchart TB
 request["Protected document or API"]:::service --> signed{Signed live session?}:::service
 signed -->|No| unauthorized["401 or login redirect"]:::error
 signed -->|Yes| state{Verified - not banned - not expired - not impersonated?}:::service
 state -->|No| denied["403 or 401"]:::error
 state -->|Yes| role{Admin endpoint?}:::service
 role -->|Yes| admin{Current role admin?}:::service
 admin -->|No| denied
 admin -->|Yes| origin{Exact Origin for mutation?}:::service
 role -->|No| origin
 origin -->|No| denied
 origin -->|Yes| allowed["Validate input and ownership"]:::service
 classDef ui fill:#e7f0ff,stroke:#4d7ec4,color:#111;
 classDef service fill:#f0e8fc,stroke:#8d72ab,color:#111;
 classDef external fill:#fff0e1,stroke:#bc8650,color:#111;
 classDef db fill:#e4f3e8,stroke:#62a47c,color:#111;
 classDef worker fill:#fff4d5,stroke:#c2a45b,color:#111;
 classDef error fill:#fbe7e7,stroke:#bd6b6b,color:#111;
 classDef infra fill:#eceff2,stroke:#87929d,color:#111;
```
