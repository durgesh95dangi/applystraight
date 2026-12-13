# Historical document: SECURITY.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](SECURITY.md.original.txt).

---

# Security — Step 12 administration & Customer Step 13

## Customer Step 13 Security Model

- **Authentication & Role Isolation:** Customer routes and `/api/customer/*` endpoints use the existing Better Auth session verification (`authorization.requireAuth(request.headers)`) enforcing live unbanned sessions and `emailVerified = true`. Public signup strictly creates `role = 'user'`; `/api/admin/*` and `/admin/*` return `403` to customer accounts.
- **PostgreSQL Row-Level Security:** All 6 customer tables (`customer_profiles`, `customer_job_preferences`, `customer_preferred_roles`, `customer_preferred_locations`, `customer_preferred_workplace_types`, `customer_preferred_employment_types`) enforce RLS scoped to `user_id = nullif(current_setting('directapply.customer_id', true), '')::uuid`. Repository transactions set transaction-local `set_config('directapply.customer_id', userId, true)` for every read and write under `directapply_server`.
- **Origin & Method Controls:** State-changing `/api/customer/*` mutations enforce same-origin validation via `checkOrigin(request)` and return `405` on unsupported methods. Strict Zod-free type/bound validators (`src/shared/customer.ts`) reject malformed ISO codes, oversized strings, invalid enums, and array overflow (`max 10` roles/locations).
- **Safe Redirect & Open-Redirect Prevention:** `?next=` login redirects are sanitized via `sanitizeCustomerRedirect(target, fallback)`, allowing only relative non-protocol-relative paths outside `/admin/*` and `/api/*`.
- **Public Projection Isolation:** `getEligibleJobsProjection` and `getEligibleCompaniesProjection` read only `jobs.is_customer_eligible = true`, `companies.status = 'active'`, and `job_effective_values`, stripping all internal notes, override histories, review flags, ATS diagnostics, raw payloads, and worker logs.
- **Bundle & Crawl Isolation:** Vite code splitting isolates `CustomerApp` (zero `/api/admin` strings/imports) from `AdminApp`. Authenticated pages set `noindex`, and `public/robots.txt` disallows `/admin`, `/api`, `/onboarding`, `/home`, `/saved`, and `/profile`.

## Step 12 administration

The existing [administrator security model](../docs/ADMIN_SECURITY.md), Better Auth sessions, RLS and separate web/worker principals remain in force. Step 12 APIs require a current verified, unsuspended administrator. Mutations require a trusted Origin, strict field allowlists and bounded bodies; administrative operations have a persistent per-actor rate limit. Authentication/account endpoints continue to prohibit direct role mutation.

CSV uploads are UTF-8 CSV only with byte/row/header/record limits, a real CSV parser and required field validation. No imported formula, file path, SQL or HTML is executed. Preview and import row values render as React text. Exact official ATS allowlists, URL validation, no redirects and existing bounded fetchers protect outbound requests; custom domains are not scraped. Manual provider/identifier/region fields must agree with detected URLs. Duplicate company/board identities are enforced by PostgreSQL, and ownership cannot transfer through import.

Worker company/board writes require a real confirmed task (validation is the temporary-only exception), current requester authorization, matching actor, native active pg-boss attempt, heartbeat, absolute expiry and current lease token. No fabricated administrator is used. Administrative progress writes are fenced too. Cancellation and lease loss prevent later writes; retries reuse permanent identities and attribution. Global and provider advisory limits are shared with synchronization; public administrative APIs do not expose native queue internals or task credentials.

Audit storage is append-only for runtime roles. The safe audit view includes actor/system attribution, correlation, bounded safe before/after values and reasons, without authentication tokens, hashes, payloads or internal company notes. User lists/details project only permitted fields. Suspension deletes sessions. Final-usable-admin protection is serialized in PostgreSQL and covers deletion, demotion, suspension and verification loss. Administrative user actions do not grant roles.

Exports are server-authorized, bounded and allowlisted. CSV formula prefixes are neutralized even after leading whitespace/control characters. Permanent companies/jobs, closed records, overrides and required security history are never deleted by maintenance. Temporary rows and resolved operational alerts have bounded retention.

A narrow `ws` override to 8.23.1 repairs the transitive Wrangler/Miniflare advisory without downgrading build tooling. See Phase 12 QA for the actual npm audit result and verification commands. Hosted TLS, secrets, resource sizing and external outage supervision remain deployment checks; local QA is not hosted certification.

Future customer queries must use effective normalized fields and the active-company/customer-eligibility predicate, and explicitly project public title, company branding, role/category, locations, employment/workplace, safe description, optional salary, application URL and distinct date fields. Exclude internal notes, raw source payloads, administrative overrides/history, audit logs, worker/queue records and private identities. No customer endpoint is introduced in Step 12.
