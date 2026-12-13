# Historical document: ARCHITECTURE.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](ARCHITECTURE.md.original.txt).

---

# DirectApply architecture

Step 13 extends the existing stable category/role records with relational families, aliases, directional feed relationships, reusable skills/profiles and validated classification rules. Durable classification intents are created by shared job persistence and processed in the existing Node/pg-boss worker; the web API/tester uses the same deterministic engine. Protected corrections, versioned evidence, CSV transfer, impact-previewed backfills and monitoring remain in the same PostgreSQL deployment and Better Auth admin boundary. [Implementation and database/API/worker details](../docs/STEP_13_IMPLEMENTATION.md), [requirements audit](../docs/STEP_13_REQUIREMENTS_AUDIT.md), [final QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_13.md).

Step 11 adds an independent Node worker and distributed scheduler using pg-boss 12.40 in the same PostgreSQL database. It reuses the existing provider adapters, normalization, atomic ingestion, duplicate detection and effective-data resolver. Durable intents, native queue claims, transactional dispatch/settlement, distributed board/provider/global limits, fenced attempts and idempotent lifecycle observations protect recovery. Protected admin controls configure schedules, pause/resume, Sync Now, queue priority, cancellation, anomaly review and worker monitoring. See [synchronization](SYNCHRONIZATION_ARCHITECTURE.md), [workers](BACKGROUND_WORKERS.md), [lifecycle](JOB_LIFECYCLE_RULES.md) and [deployment](DEPLOYMENT.md). The web runtime remains React/Vite/Cloudflare Worker; no framework replacement or hosted deployment was introduced.

Step 10 extends the shared extraction registry with Lever global/EU and Ashby. One bounded runner handles retrieval, pagination, eligibility and partial results; provider adapters map into the existing normalization input. Structured source geography enters shared normalization, and current ingestion/effective/override/visibility/duplicate services remain provider-independent. The only new database field is the excluded-record counter on ingestion history. [Integration architecture](ATS_INTEGRATIONS.md), [field contracts](ATS_PROVIDER_MAPPING.md) and [Phase 10 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_10.md) supersede earlier provider-deferred status notes below.

DirectApply has one Better Auth identity system and one PostgreSQL data model for its administrator and future customer interfaces. Administrator security, company/ATS configuration, Greenhouse extraction, normalization/rule administration, permanent ingestion and Step 9 job management are implemented. The three Step 8 audit defects are fixed. The emitted Worker smoke passes. Hosted migration/deployment, CPU/memory and database latency remain release verification. See [Step 9 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_9.md), [management](JOB_MANAGEMENT.md), [storage schema](DATABASE_SCHEMA.md), [ingestion](JOB_INGESTION.md), [normalization contracts](../docs/JOB_DATA_SCHEMA.md) and historical [foundation QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_1_3.md).

## Job management layers

ATS/manual original inputs and latest private payloads feed the shared normalizer. Source-normalized job columns and relationships remain independent from persistent typed administrator overrides. One effective resolver combines them and updates indexed scalar/JSON/location projections and quality issues inside the source/admin transaction. Listing, detail, company tabs, dashboard counts, publication and duplicate review consume the same effective values and eligibility policy.

Management mutations require live verified administrator authorization, trusted Origin and optimistic job versions. Database actor/operation guards preserve identity, discovery/observation semantics and administrative decisions during ingestion. Manual jobs have real company/UUID identity without synthetic ATS IDs. Canonical groups use explicit review, sorted locks and flat reversible links, preserving source records. Activity is append-only and summarizes large/sensitive values. [Override](JOB_OVERRIDE_RULES.md) and [publication](JOB_PUBLICATION_RULES.md) documents define field ownership and policy.

## Current runtime

The repository uses React, TypeScript and Vite with a Cloudflare Worker backend. It does not currently contain Next.js or server actions. The proposed Next.js structure remains documented below; no framework migration was performed.

| Layer                               | Implementation                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Browser entry                       | src/main.tsx and React Router                                                                                 |
| Existing account pages              | src/App.tsx; existing landing, auth and account URLs preserved                                                |
| Admin application                   | src/admin/AdminApp.tsx; separate login, protected AdminLayout, central navigation, dashboard and placeholders |
| Shared UI                           | src/components/ui/ with existing theme and styles                                                             |
| Auth client                         | src/lib/auth-client.ts with the installed Admin client plugin                                                 |
| Auth configuration and API dispatch | server/auth.ts                                                                                                |
| Server authorization                | server/authorization.ts exports createAuthorization with reusable requireAuth and requireAdmin functions      |
| Security helpers                    | server/security.ts provides typed access errors, safe audit events, canonical paths and response headers      |
| Production adapter                  | server/worker.ts uses the existing pg pool and serves authorized documents through the ASSETS binding         |
| Local adapter                       | scripts/dev.mjs runs the same guards before serving the Vite admin document                                   |
| SQL changes                         | Ordered, transactional migrations in supabase/migrations                                                      |
| Operator role assignment            | scripts/admin-role.mjs with account inspection and exact identity confirmation                                |
| Testing                             | Playwright auth, admin, foundation, project and QA suites; scripts/test-worker.mjs for the production runtime |

Better Auth version 1.7.29 is reused. Its official Admin plugin is enabled with defaultRole user and adminRoles admin. Both plugin role definitions deliberately have no account-management permissions in this milestone. The plugin's administrative operations are blocked by HTTP dispatch and Better Auth server hooks. No two-factor plugin, MFA table, challenge UI or MFA enforcement is implemented, following the latest task scope.

## Authentication and request flow

Public signup, verification, sign-in, password recovery and password changes retain the existing Better Auth implementation and PostgreSQL adapter. Public user creation is forced to the user role by the server hook and database default. The installed plugin rejects ordinary input that tries to set its role field.

The admin login at /admin/login uses the same email/password sign-in endpoint. It checks /api/admin/session before navigating to /admin/dashboard. A regular user receives an access-denied message and the attempted admin-login session is signed out. Protected pages share a desktop sidebar, mobile drawer, header and account menu, while public and login routes remain independent.

Every protected admin document and API validates the signed session through Better Auth with cookie caching disabled. The server then joins the current database session and user, checking expiry, verified email, current role, ban state and absence of impersonation. A frontend session or hidden navigation cannot authorize access.

| Request                          | Signed out          | Regular user | Administrator                                               |
| -------------------------------- | ------------------- | ------------ | ----------------------------------------------------------- |
| /admin/login                     | Login page          | Login page   | Client forwards to dashboard after server verification      |
| /admin and /admin/* except login | 302 to /admin/login | 403          | Authorized document; /admin forwards to dashboard           |
| GET /api/admin/session           | 401                 | 403          | 200 with safe name, email, ID, role and access confirmation |
| Unimplemented /api/admin/*       | 401                 | 403          | 404 after authorization and origin validation               |
| Better Auth /api/auth/admin/*    | 401                 | 403          | 403; management operations intentionally disabled           |

The Worker receives all requests first so encoded admin paths cannot bypass document checks. Ordinary static/public requests delegate immediately to ASSETS. The local Vite adapter applies equivalent canonical path handling. Every private response has no-store caching and safe browser headers. The admin UI also checks access when the browser regains focus.

Future admin handlers and server-side services must call the same requireAdmin guard before accessing private data. If server actions are introduced in a later framework migration, each action requires the guard as well. Enabling a plugin management endpoint is a separate feature requiring explicit permissions, server validation and tests.

## Sessions and request security

The existing seven-day session duration and daily sliding refresh are explicit. Cookie caching is disabled. Session cookies are HttpOnly and SameSite=Lax, with Secure enabled for HTTPS origins; loopback HTTP development omits Secure.

Only the canonical origin is trusted. Every authentication mutation requires the matching Origin header, including direct API calls without cookies. Better Auth's origin and CSRF checks remain enabled. This is intentionally stricter than permitting arbitrary clients with omitted Origin headers.

Authentication rate limiting persists in PostgreSQL. Sign-in allows five attempts per ten seconds per trusted client IP, public signup allows ten per minute, and verification/recovery email requests allow three per minute. Cloudflare supplies the trusted connecting-IP header; the local adapter overwrites it with the actual socket address. Standard Retry-After is added to the installed plugin's X-Retry-After response.

The frontend keeps sign-in busy until navigation completes, avoiding a session-refresh/navigation race. Existing password reset and password change session-revocation behavior remains covered by regression tests.

## Database and privileges

Authentication remains in the private directapply_auth schema; profiles remain in public.profiles. The existing profile trigger and foreign key remain intact. The hosted database has better_auth_v1, admin_security_v1, companies_v1 and company_boards_v1 applied.

The new additive migration adds role, banned, banReason and banExpires to the existing user table, plus impersonatedBy to sessions for plugin compatibility. Existing users receive user without recreating identities, hashes or profiles. The upgrade test also verifies preservation of existing sessions until an explicit role change.

The directapply_server group has no login, superuser or RLS-bypass rights. Existing profile RLS permits this backend group to read profiles; the profile API restricts results to the signed-in user's ID. Browser roles have no private-schema access. Private auth tables retain their existing grants rather than enabling incompatible RLS policies.

A separate directapply_role_manager group can assign roles. The migration grants it to the migration operator, never to directapply_server. The role guard trigger rejects non-user inserts and role changes from an untrusted database identity. A second trigger atomically revokes the user's sessions and records an audit event whenever their role changes, including authorized manual SQL changes.

The private security_audit_log table has RLS enabled. The runtime can insert only the event, outcome, actor ID and target ID columns; it cannot read, change or remove audit history. Browser roles have no access. Role-change triggers also record the previous/new role and database operator. Application events cover sign-in, sign-out, administrator access/denial, blocked account operations and origin violations. Passwords, session tokens, email addresses, request bodies and raw headers are not recorded.

Exact hosted counts after this migration were zero Better Auth users and zero profiles. Local development accounts live in a separate database. The documented directapply_worker login was absent at inspection; configure the deployed application with a dedicated login that inherits only directapply_server. Never use the role-manager or database-owner credentials in the Worker.

Local development and browser tests run the API with the directapply_server role. Test fixtures and migrations use a separate owner pool. Tests prove that the restricted runtime cannot promote a user or read audit records. Better Auth cookies do not automatically populate Supabase Auth JWT claims such as auth.uid().

## Migrations and operator access

scripts/migrate.mjs applies an explicit ordered migration list under a transaction and advisory lock, skipping recorded versions. The historical legacy Supabase Auth migration remains unchanged and is not replayed against the Better Auth database.

See docs/ADMIN_SECURITY.md for the complete account inspection, confirmed assignment, demotion and deployment instructions. No real account was promoted as part of implementation.

## Verification and release limits

On 29 November 2026, all forty-two desktop/mobile foundation, authentication, security, configuration and defensive QA cases passed. Lint checks TypeScript unused declarations and Prettier formatting using existing dependencies. Type checking, the production build and Wrangler dry run passed. The emitted bundle also passed a real Workers-runtime check against isolated PostgreSQL, using simulated Resend delivery. The local 28-item tracker is complete; the QA report records the conditional development GO and outstanding live release gates.

The Worker check covers email verification, role defaults, login, HTTPS cookies, unauthorized document/API denial and immediate role revocation. Browser tests cover customer rejection, signup/update tampering, expiry, logout replay, bans, migration preservation and operator confirmation.

A public deployment and live hosted email/callback verification remain release operations. Audit retention and off-device monitoring are not configured. Administrators currently authenticate using a verified email and password; MFA is deferred. Historical QA is documented in [Steps 4–6 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_4_6.md) and [Step 7](../docs/STEP_7_IMPLEMENTATION.md). Current ingestion/regression evidence is in [Step 8 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_8.md). The previous Worker execution block is resolved; hosted CPU/memory headroom still requires measurement before release. Customer features remain deferred.

## Company and ATS services

Companies and their boards use the same PostgreSQL pool and admin guards. `server/companies.ts` and `server/ats/service.ts` are authorized HTTP service boundaries. SQL is isolated in `server/companies/repository.ts` and `server/ats/repository.ts`; shared validators/contracts live under `src/shared/`. No new database adapter or authentication mechanism was introduced.

The public tables have backend-only RLS/grants, UUID foreign keys, versioned writes and private audit triggers. Company identity and creation fields remain stable. Boards belong to one company; provider/region/case-insensitive identifier is globally unique. Enabling a board is independent of its test status. Changing its endpoint identity invalidates verification. Connection testing stores no jobs or ATS secrets; explicit Step 8 imports store jobs separately.

`src/shared/ats.ts` defines deterministic URL detection, provider adapters, regions, endpoint builders and response validators. Connection tests and extraction share `server/ats/http.ts`, which uses fixed official HTTPS hosts and blocks redirects. Connection tests use an 8-second/5 MiB ceiling; extraction has its separately documented bounds. PostgreSQL counters and transaction-scoped advisory leases enforce shared rate/concurrency limits. Connection-preview results use short-lived actor/endpoint-bound HMAC receipts. Saved tests recheck authorization after I/O and reject concurrent configuration changes. Normalization itself makes no outbound requests.

The admin company module lives in `src/admin/companies`; board dialogs/workspaces live in `src/admin/ats`; normalization administration lives in `src/admin/normalization`. Dashboard company and ATS metrics query real services. Job and synchronization metrics remain unavailable. Permanent ingestion/storage, background workers and customer discovery remain future modules.

## Normalization configuration and temporary data

`server/normalization` contains independent modules and a provider-independent orchestrator. It loads one immutable rule snapshot per batch, indexes exact dictionaries and compiles restricted RE2 matchers once. Stable category/role IDs, explicit priorities, conservative conflict handling, provenance and quality checks produce deterministic business fields. HTML uses a parser allowlist; URLs/dates/salary are validated without network calls or estimates. Private raw provider data never enters a normalized preview response.

The additive normalization migration creates configuration/taxonomy/version tables only. Its seed bootstrap runs inside `scripts/migrate.mjs` under the same migration transaction; use that runner. Atomic configuration writes require current admin identity and expected version and create a snapshot plus private audit event. Browser roles have no grants; runtime cannot rewrite history. No hosted normalization migration was applied during local implementation.

To reuse Step 6 originals without refetch, an actor/application-scoped per-isolate memory cache retains a bounded source sample with five-minute access expiry (100 rows/1 MiB per entry, eight entries/8 MiB serialized data per isolate). Expired entries are pruned on cache operations or isolate disposal. Normalization rechecks current actor and company/board eligibility. Different-instance misses/eviction return 410; they never trigger an implicit provider call. Browser review state contains only the bounded safe projection and clears on full page exit/expiry. Step 8 imports additionally require a current normalized version and revalidate cached originals. There is no shared cache service or background worker. See [schema](../docs/JOB_DATA_SCHEMA.md) and [rules](../docs/NORMALIZATION_RULES.md).

## Permanent storage and manual ingestion

`server/jobs/{service,repository,runs,queries,content}.ts` implements the shared source-to-storage path, DTOs in `src/shared/jobs.ts`, and relational schema in `job_ingestion_v1`. The board/company/provider FK and unique board/external-ID constraint anchor identity. Short 100-record transactions bulk-upsert jobs and replace only changed related data, persist one latest private payload and commit run counters together. Reauthorization, board/rule checks, global/per-board admission and expiring durable run tokens guard each import. Missing/invalid optional source fields preserve accepted values; explicit removals replace relationships. Candidate duplicates remain independent records. The HTTP path is capped at 1,000 rows; offline benchmarks do not certify hosted Worker resources. [Ingestion](JOB_INGESTION.md) describes failure recovery, limits and retention.

## Proposed Next.js target structure

The user proposed the following organization after the baseline review. It is a target for a possible Next.js App Router migration, not the current repository structure. The existing Vite/Worker implementation remains in use for this milestone. Resolve the framework choice before implementing framework-specific routes; moving files alone will not introduce Next.js routing or server execution.

```text
src/
  app/
    layout.tsx
    (auth)/
      auth/
        sign-in/
        sign-up/
        callback/
        forgot-password/
        reset-password/
        resend/
    (customer)/
      home/
      explore/
      saved/
      profile/
    admin/
      layout.tsx
      dashboard/
      companies/
      jobs/
      integrations/
      sync-logs/
      users/
      settings/
    api/
      auth/[...all]/route.ts
      admin/
      jobs/
  components/
    admin/
    customer/
    shared/
    ui/
  lib/
    auth.ts
    auth-client.ts
    permissions.ts
    db/
    services/
      admin/
    ats/
    normalization/
  workers/
```

Preserve the existing landing, account and password-change URLs during any framework migration as well as the auth routes shown above. Each migrated route needs its appropriate `page.tsx` or `route.ts` entry point. Keep the existing shadcn/ui primitives in `components/ui/`; use `components/shared/` for shared composed components. Company and ATS modules now exist in the current Vite/Worker structure described above. Customer discovery, job ingestion and background workers remain future milestones.

### Security boundaries for the target

- `lib/auth.ts` contains server-only Better Auth configuration reusing the existing database adapter, secret and identity schema. `lib/auth-client.ts` contains browser-safe client configuration only.
- `lib/permissions.ts` contains server-only reusable session, role and permission checks. It must not be imported into client components.
- `app/admin/layout.tsx` provides the admin shell and a server check. Every protected page, Route Handler, Server Action and admin service must also authorize access before reading or changing private data. A layout check alone is insufficient, as described in the [Next.js authentication guide](https://nextjs.org/docs/app/guides/authentication).
- `app/api/auth/[...all]/route.ts` adapts the existing Better Auth handler, including restrictions on the plugin's own admin operations. `app/api/admin/` handles application admin endpoints. Both use the same authoritative security policy.
- `lib/services/admin/` holds server-only use cases shared by pages, handlers and actions. Keep route entry points thin rather than duplicating database and authorization behavior across them.
- `lib/db/` owns server-only PostgreSQL access. `lib/ats/` owns provider configuration and adapters. Neither may expose credentials, raw provider responses or logs through customer response types.
- `lib/normalization/` provides deterministic validation and normalization. `workers/` holds background execution logic; a directory does not provide scheduling, queues or deployment by itself. Select the runtime when synchronization is in scope.

Route groups such as `(customer)` organize pages; they do not grant or restrict access. The customer application remains deferred. Preserve root-level `supabase/migrations/`, `scripts/` and `tests/` alongside this source layout.

### Migration boundary

A Next.js migration would change routing, rendering, build scripts, local server integration and deployment packaging. Choose and verify the hosting adapter before replacing the working Vite/Worker entry points. Reuse the existing Better Auth configuration and PostgreSQL schema, preserve cookie and email callback behavior, and rerun the complete auth baseline before resuming feature development. No framework migration or folder restructuring is included in this documentation update.
