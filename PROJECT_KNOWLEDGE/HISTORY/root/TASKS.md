# Historical document: TASKS.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](TASKS.md.original.txt).

---

# DirectApply task tracker

Updated 6 December 2026 (Asia/Kolkata). **Customer Step 14 (Customer Job Discovery, Search, Filtering and Personalized Matching)** is complete locally with **GO for Step 15**: `npm run lint`, `npm run deploy:check`, `npm run test:customer` (`7/7`), `npm run test:worker`, `scripts/verify-step14-search.mjs` (`16` queries, `20` controlled eligibility fixtures, Personas A–D, `1k–100k` benchmarks), and `137` Playwright E2E checks (`9` intentional skips, `0` failures). See [Phase 14 QA Report](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_14.md), [Job Search Architecture](JOB_SEARCH_ARCHITECTURE.md), and [Matching Rules](JOB_MATCHING_RULES.md).

## Customer Step 14 — Job Discovery, Search, Filtering & Personalized Matching

- [x] Additive PostgreSQL migrations (`customer_search_v1` & `customer_search_perf_v1`) adding eligible/partial/trigram/full-text/geography/salary indexes, `public.customer_matching_settings`, and RLS-isolated `public.customer_search_events`
- [x] Centralized strict `CUSTOMER_ELIGIBLE_SQL` eligibility service resolving effective admin overrides (`job_effective_values`) without leaking internal notes/drafts/closed/suppressed/blocked jobs
- [x] Public `/api/jobs`, `/api/jobs/recent`, `/api/jobs/suggestions`, and `/api/jobs/filters` endpoints with single-pass `GROUPING SETS` facets, two-stage ID slicing, salary currency isolation, keyset cursor pagination, IP rate limiting (`180/min`), and 10s cache invalidated on `/api/admin/*` writes
- [x] Rule-based personalized `GET /api/customer/jobs/recommended` engine with configurable weights (`GET/PATCH /api/admin/intelligence/matching`), transparent `match_reasons`, macro-region remote matching, strict geographic exclusions (US-only remote excluded for IN), and separated `broader_matches`
- [x] Functional guest & authenticated `/home` discovery UI and dynamic URL-synced `/explore` search/filter UI with live suggestions, mobile bottom filter sheet (`min-h-12` touch targets), and zero hardcoded job data
- [x] End-to-end backend/scale benchmark script (`scripts/verify-step14-search.mjs`), Worker runtime checks (`scripts/test-worker.mjs`), desktop/mobile Playwright E2E (`tests/customer-discovery.spec.ts`), full regressions, and Phase 14 docs/QA report

Updated 5 December 2026 (Asia/Kolkata). **Customer Step 13 (Customer Application Foundation, Authentication, Onboarding and Profile Management)** is complete locally with **GO for Step 14**: `7/7` DB/RLS/service checks (`scripts/verify-customer.mjs`), `6/6` customer desktop+mobile Playwright specs (`tests/customer.spec.ts`), `125` executed regression specs (`0` failures, `9` intentional desktop-only skips), Worker security suite (`npm run test:worker`), and `npm run lint` (`0` violations). See [Customer QA Report](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_CUSTOMER_STEP_13.md), [Customer Architecture](CUSTOMER_APPLICATION_ARCHITECTURE.md), and [Customer Schema](CUSTOMER_PREFERENCES_SCHEMA.md).

## Customer Step 13 — Customer Foundation, Onboarding & Profile Management

- [x] Non-destructive PostgreSQL schema (`customer_foundation_v1`) for customer profiles, job preferences, preferred roles/locations/workplace/employment types with per-user RLS (`directapply.customer_id`) and registration trigger backfill
- [x] Authenticated `/api/customer/*` services (`session`, `profile`, `preferences`, `onboarding`, `onboarding/complete`, `taxonomy/roles`, `taxonomy/locations`, `account`) plus `is_customer_eligible` public job/company projections
- [x] Responsive mobile-first bottom nav (`<768px`, `48px` tap targets) & desktop top nav (`>=768px`), plus distraction-free onboarding layout
- [x] Shared customer UI kit (`CustomerNavigation`, `PageHeader`, `Controls`, `Feedback`, `JobCard`, `CompanyCard`, `ConfirmationDialog`, `OnboardingControls`) adhering strictly to `src/theme.css` tokens
- [x] Public routes (`/`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/privacy`, `/terms`, `/explore`, `/companies`), SEO (`robots.txt`, `sitemap.xml`), and protected routes (`/onboarding`, `/home`, `/saved`, `/profile`, `/profile/edit`, `/profile/preferences`, `/profile/settings`)
- [x] Customer service/RLS verification (`scripts/verify-customer.mjs`), desktop/mobile Playwright E2E (`tests/customer.spec.ts`), auth/security/admin regressions, Worker smoke, and documentation published

Updated 5 December 2026 (Asia/Kolkata). Step 13 is complete locally with documented taxonomy/evaluation limits: 245 full regressions passed, zero failed and nine intentional desktop-only skips. See [requirements audit](../docs/STEP_13_REQUIREMENTS_AUDIT.md), [implementation](../docs/STEP_13_IMPLEMENTATION.md) and [final QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_13.md). The Steps 1–12 records below are retained history. Hosted deployment, MFA and customer features remain release/future work.

## Independent final administrator acceptance

Subsequent desktop UI redesign is complete: shared Companies/Jobs filter drawers, selection-dependent bulk controls, frequency presets, four primary dashboard metrics, QA/local badges, compact health/activity panels and consistent tables/spacing. Passed 51 affected desktop checks and six final retests; screenshots and command evidence are linked in [desktop verification](../../../qa/evidence/desktop-redesign/verification.json). Mobile redesign is outside this change's scope.

- [x] Actual administrator journey: Cloudflare, Spotify, Notion and Lever EU Prima
- [x] Clean/repeated real-company CSV with independent live workers
- [x] Real-user authorization, suspension/revocation/restoration, settings and audit
- [x] Actual automatic scheduling and browser-independent synchronization
- [x] 208/208 full desktop/mobile regressions plus four live acceptance specs (212/212)
- [x] 64 controlled lifecycle/recovery/import/monitoring integration groups
- [x] 40 real-job samples / 800 source/database/UI comparisons without discrepancies
- [x] Web/worker/PostgreSQL restart preserves permanent data, overrides and settings
- [x] 10k/50k/100k stored-job and 100–10k CSV benchmarks with capacity limits documented
- [x] Six product defects fixed and retested; no unresolved P0/P1 issue
- [x] TypeScript, lint, build, emitted Worker, deployment dry run and dependency audit
- [x] Ten requested reports, real-company CSV, reusable tests and sanitized evidence

Decision: [final report](../../QA-REPORTS/HISTORICAL/docs/FINAL_ADMIN_QA_REPORT.md). Detailed cases: [inventory](../../QA-REPORTS/HISTORICAL/docs/QA_TEST_CASES_STEPS_1_12.md). Existing development data was preserved; no Step 13 work was started.

## Step 12 — monitoring, bulk imports and administrator completion

Implemented 2 December 2026. Final verification passed; GO for customer development. See [Phase 12 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_12.md) and [final administrator QA](../../QA-REPORTS/HISTORICAL/docs/FINAL_ADMIN_QA_REPORT.md). Existing modules, data and runtime architecture are retained. No Step 13 work is included.

- [x] Additive import staging, persistent administration queue, monitoring, alert and settings schema
- [x] CSV template/parser, mapping, validation, duplicate/ownership protection and paginated preview
- [x] Exclusions, conservative preferences, confirmed background processing and persistent history
- [x] Verification, shared initial sync, bounded processing, cancellation, retries and restart recovery
- [x] Bulk company actions and safe authorized exports
- [x] Actual database/provider/queue/worker/scheduler/freshness/quality monitoring
- [x] Persistent deduplicated alerts, acknowledgement, recovery and retention
- [x] Protected user management, session revocation and final-usable-admin guard
- [x] Safe append-only audit viewer and versioned global settings
- [x] Operational, security, schema and administrator documentation
- [x] 100–10,000-row synthetic benchmarks and limited live public ATS verification
- [x] Final complete regression and verification decision: 206/206 full, 64/64 final affected, 30 controlled import/monitoring checks, 34 sync checks; GO

## Step 11 — Automated synchronization and background workers

- [x] Additive migrations, persistent pg-boss queue and separate worker role
- [x] Independent Node worker, distributed scheduler, heartbeat and safe health command
- [x] Global/board intervals, jitter, eligibility, priorities and pause/resume
- [x] Shared extraction/normalization/ingestion for all providers and both Lever regions
- [x] Distributed board/global/provider limits and manual import conflict protection
- [x] Fenced native/application leases, transactional settlement and crash recovery
- [x] Reliable identity observations, conservative missing/closure/reopening and anomaly review
- [x] Draft/eligible-new-job publication policy with overrides/visibility/suppression preservation
- [x] Protected Sync Now, queue cancellation/retry/priority and server-paginated filters/history
- [x] Company board settings, real dashboard metrics and worker monitoring
- [x] Structured operational events and bounded retention without permanent job deletion
- [x] Live connection/queue/import verification and captured repeat for four provider/region boards
- [x] Synthetic 10/100/500/1,000-board benchmarks
- [x] Controlled recovery/lifecycle/security tests and desktop/mobile synchronization workflows
- [x] Final 198/198 full regressions, 50/50 affected checks, 34 controlled checks, lint/build/Worker packaging and GO decision recorded in Phase 11 QA
- [ ] Hosted worker/login/TLS/resources/deployment (Step 16 release work)

## Step 10 — Lever and Ashby extraction

- [x] Verify Steps 8/9 baseline and current official provider contracts
- [x] Lever global/EU endpoints, complete description mapping, multiple locations, employment/workplace and compensation
- [x] Bounded skip/limit pagination, repeat detection and partial-page failure retention
- [x] Ashby listing eligibility, stable official posting identities, structured addresses and independent Salary components
- [x] Shared normalization/storage/management integration with preserved dates, overrides, visibility and suppression
- [x] Registry capabilities and common preview/import/global integration/storage/history actions
- [x] Additive excluded-record migration and reconciled eligibility counts
- [x] Real public verification: Spotify, Prima EU, Linear, Ashby and Greenhouse with isolated idempotent storage
- [x] Actual 100/500/1,000/5,000-job retrieval/mapping/normalization/storage/request/memory benchmarks
- [x] Worker runtime including Lever global/EU and Ashby; production packaging
- [x] Full 192/192 Steps 1–10 desktop/mobile regression
- [x] Final 54/54 affected checks and 20/20 provider checks, documentation and GO for Step 11 development
- [ ] Hosted migration/deployment and intended-plan resource/TLS/identity checks (production release work)

## Step 9 — Administrator job management

- [x] Additive management migration; preserve imported identity and discovery dates
- [x] Indexed effective fields/locations and a shared resolver
- [x] Advanced search, combined filters, deterministic sorting and URL pagination
- [x] Real overview counts, company jobs integration and dashboard activity/publication
- [x] Details: overview, descriptions, private source, normalization, corrections, duplicates, activity
- [x] Manual create/edit, normalization suggestions, explicit choices and duplicate warnings
- [x] Typed persistent overrides, explicit null, retained history and source-conflict decisions
- [x] Mandatory publication validation and centralized customer eligibility
- [x] Publish/unpublish/hide/restore; manual-only close/reopen
- [x] Reversible duplicate reviews and flat canonical groups without deletion
- [x] Quality issues with blocking/warning review, reasons and evidence-based reopening
- [x] Stored re-normalization without provider requests or observation-clock changes
- [x] Bounded independent bulk actions and stale-version protection
- [x] Append-only activity and current administrator/Origin/field security
- [x] Isolated 1k/10k/100k listing/filter/bulk benchmarks
- [x] Emitted Worker management smoke verification
- [x] Schema, management, override, publication, duplicate and QA documentation
- [x] Final 172/172 desktop/mobile regression and 54/54 affected-suite checks, lint, production build and Worker packaging — GO for Step 10 development
- [ ] Hosted migration, restricted identity/TLS and resource/latency deployment checks (release work)

The historical phase sections below retain their original test snapshots; current evidence supersedes prior development gates.

## Historical Steps 1–3 QA verification tracker

**28/28 categories verified locally at the foundation milestone.** All 42 desktop/mobile automated executions passed in that clean run and pass again within the current 118-case regression. This is a local development gate, not a public production release certification. See [foundation QA report](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_1_3.md) for historical evidence and [Step 7 report](../docs/STEP_7_IMPLEMENTATION.md) for the latest scope and limitations.

### Step 1 Project foundation 6 of 6

- [x] Project configuration against the actual Vite/Worker runtime
- [x] PostgreSQL connectivity
- [x] Database schema and migrations
- [x] Better Auth functionality
- [x] Environment and secrets in the local/build scope
- [x] Production build

### Step 2 Admin security 7 of 7

- [x] Admin and user roles
- [x] Admin login and logout
- [x] Protected admin routes
- [x] Protected APIs and direct server guards; no server actions currently exist
- [x] Privilege escalation prevention
- [x] Session expiration and revocation
- [x] Security configuration

### Step 3 Admin application 8 of 8

- [x] Admin layout
- [x] Sidebar and navigation
- [x] Header and account menu
- [x] Dashboard
- [x] Placeholder pages
- [x] Responsive design
- [x] Accessibility within the documented keyboard/contrast scope
- [x] Loading and error states

### Final integration testing 7 of 7

- [x] End-to-end user workflow
- [x] End-to-end admin workflow
- [x] Regression testing
- [x] Confirmed bug fixes; no unresolved P0/P1 code defects in tested scope
- [x] TypeScript and linting
- [x] QA report
- [x] CONDITIONAL GO decision for Step 4 development

Live release gates remain open: hosted HTTPS/callback smoke testing, real email delivery and deployed database identity/TLS. Owner account assignment requires confirmation. MFA remains intentionally deferred. Step 4 is complete; see [Company Management report](../docs/COMPANY_MANAGEMENT.md).

## Step 4 Company Management

- [x] Database schema and migrations
- [x] Company creation and validation
- [x] Company listing
- [x] Search, filters and pagination
- [x] Company details and editing
- [x] Activation and deactivation
- [x] Duplicate detection
- [x] Company management security

## Step 5 ATS Configuration

- [x] Company boards database
- [x] Greenhouse detection
- [x] Lever detection and regions
- [x] Ashby detection
- [x] Manual configuration
- [x] Connection testing
- [x] Board editing and status management
- [x] Global integrations page
- [x] SSRF protection

## Step 6 Greenhouse Extraction

- [x] Shared adapter architecture
- [x] Greenhouse API integration
- [x] Source field mapping
- [x] Timestamp accuracy
- [x] Response validation
- [x] Partial and failed extraction handling
- [x] Extraction eligibility
- [x] Temporary jobs preview
- [x] HTML sanitization through a private-HTML/plain-text-preview boundary
- [x] Concurrency and performance within documented local limits

## Steps 4–6 Final Integration and Regression

- [x] Live Greenhouse API tests — two public boards, full source comparisons
- [x] Live Lever API tests — global and EU
- [x] Live Ashby API tests
- [x] Complete end-to-end workflow
- [x] Dashboard accuracy
- [x] Authorization and security
- [x] Responsive design — all six requested widths
- [x] Steps 1–3 regression tests
- [x] Critical bug fixes — duplicate source IDs and snapshot completeness
- [x] TypeScript and linting
- [x] Production build and emitted Worker integration
- [x] Final QA report and decision — CONDITIONAL GO for Step 7 development

**39/39 requested Steps 4–6 checklist categories verified within the documented local/live scope.** The historical 98-case QA and current 118-case regression pass. Hosted callbacks, real email delivery, deployed database identity/TLS, large-board Worker resource headroom and broader device/accessibility coverage remain open; these checkboxes do not certify public production release. See [QA report](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_4_6.md), [extraction design](../docs/GREENHOUSE_EXTRACTION.md) and [ATS implementation](../docs/ATS_CONFIGURATION.md). Current Step 7 status follows.

## Step 7 Normalization foundation

- [x] Unified job data structure
- [x] Job category and role taxonomy — 20 categories, 76 roles
- [x] Database migrations — additive configuration migration and transactional seed bootstrap, exercised locally
- [x] Initial dictionaries — 161 rules and attributed local geography
- [x] Rule matching engine
- [x] Rule versioning

## Step 7 Normalization modules

- [x] Job titles
- [x] Role classification
- [x] Seniority
- [x] Locations and countries
- [x] Multiple locations
- [x] Workplace type
- [x] Remote eligibility
- [x] Employment and contract types
- [x] Departments and teams
- [x] Description sanitization
- [x] Salary
- [x] Dates and URLs
- [x] Data quality assessment

## Step 7 Admin functionality

- [x] Normalization overview
- [x] Category and role management
- [x] Rule management
- [x] Normalization Playground
- [x] Greenhouse integration — bounded private source reuse, no provider refetch
- [x] Normalized job preview
- [x] Unclassified job review

## Step 7 Quality assurance

- [x] Unit tests
- [x] Database tests
- [x] Integration tests
- [x] Security tests
- [x] Performance benchmarks — 100, 1,000 and 10,000 jobs offline
- [x] End-to-end tests
- [x] Regression tests — full suite 118/118
- [x] Production build and documentation — TypeScript, lint, Vite build and Wrangler dry run pass
- [x] **Emitted Worker runtime verification — passes on the latest 30 November recheck; the historical Application Control block is resolved. Hosted resource verification remains separate.**

At the Step 7 milestone, all 34 implementation/local QA categories were delivered. Its historical runtime block is now resolved by a passing emitted Worker smoke test. The historical 118-case suite passed in 243.247 seconds, followed by eight passing API/UI checks. Step 8's checklist and current verification follow; offline performance is not a hosted/Free-plan capacity guarantee.

## Step 8 Permanent storage and ingestion

- [x] Relational jobs, locations, departments/teams and fixed-precision salary ranges
- [x] Additive migration, composite board/company/provider FKs and source uniqueness
- [x] Future manual identity without a fake ATS board; no manual creation interface
- [x] Backend-only RLS/grants, verified actor trigger and immutable discovery/visibility
- [x] Latest private original source payload and accepted generic normalization input
- [x] Provider-independent bounded batch ingestion using one normalization snapshot
- [x] Canonical source/normalized/relationship/payload hashes and version-only updates
- [x] Identity-safe repeat imports, changed records and efficient unchanged observations
- [x] Missing/invalid optional field preservation and explicit atomic removals
- [x] Separate source publication/update, discovery, observation and content-change dates
- [x] Stale observation rejection and no automatic closure/deletion/publication
- [x] Conservative indexed same-company cross-board candidates without merging
- [x] Durable per-board/global admission, rate/cooldown limits and expired-run recovery
- [x] Short atomic chunks, per-record rollback isolation and committed result counters
- [x] Explicit permanent live Import Jobs and server-owned normalized-preview imports
- [x] Read-only global/company jobs, search/filters/pagination and company-name selection
- [x] Manual ingestion history/details and actual dashboard/discovery-day statistics
- [x] Unit/database/API/security/concurrency/transaction/browser test implementation
- [x] Limited live Greenhouse ingestion and repeat verification in an isolated database
- [x] 100/1,000/5,000/10,000-job storage benchmarks and 100,000-row query plans
- [x] TypeScript, lint, production build, Wrangler packaging and zero-vulnerability audit
- [x] Schema/ER, pipeline, retention, duplicate rules, samples, QA report and tracker
- [x] Emitted Worker smoke test — current recheck passes
- [x] QA8-A1 — prevent department/team hash collisions and verify changed child rows
- [x] QA8-A2 — preserve latest source-update timestamps for generic inputs with omitted raw payloads
- [x] QA8-A3 — recheck board/company/version eligibility after empty provider responses
- [x] Regression coverage and rerun after the three fixes
- [ ] Hosted nonempty-import CPU/memory/database-latency verification and controlled deployment checks

Historical Step 8 sign-off passed **146/146** desktop/mobile cases, followed by **28/28 ingestion checks**. [Phase 8 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_8.md) retains that evidence. Step 9 now adds editing, manual creation, publishing, corrections, duplicate review and quality management. Automatic closure, scheduling, Lever/Ashby extraction and customer search remain deferred.

Follow-up: all three audit defects are fixed and covered by permanent tests. See the Phase 9 report for current full regression and runtime evidence. The earlier pending-work audit remains preserved in the Phase 8 report.

## Administrator security milestone

| Task                                                   | Status                        | Evidence                                                                                                       |
| ------------------------------------------------------ | ----------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Inspect existing auth, session management and database | Complete                      | Better Auth 1.7.29, Kysely/pg, existing migrations and hosted grants reviewed                                  |
| Enable official Admin plugin                           | Complete                      | Explicit user default and admin role; unused account-management permissions disabled                           |
| Add roles without replacing identities                 | Complete                      | Additive admin_security_v1 migration; upgrade test preserves existing user/profile/session records             |
| Prevent role escalation                                | Complete                      | Input restrictions, forced signup default, blocked plugin operations and database role guard                   |
| Add trusted promotion procedure                        | Complete                      | Operator inspection, exact UUID/email confirmation, verified-account requirement and transactional role change |
| Add separate admin login                               | Complete                      | /admin/login reuses Better Auth and denies regular users                                                       |
| Add reusable server authorization                      | Complete                      | requireAuth and requireAdmin check current database session, role, verified email and ban state                |
| Protect admin documents and APIs                       | Complete                      | Worker and local adapter; canonical encoded paths tested; 401/403 outcomes                                     |
| Apply immediate role revocation                        | Complete                      | Database role-change trigger revokes sessions atomically; current role read on protected requests              |
| Configure cookies, origins, CSRF and rate limits       | Complete                      | HTTPS cookie checks, trusted-origin mutation tests and real database limiter tests                             |
| Add protected audit history                            | Complete                      | Private RLS table, restricted runtime INSERT privileges and no credentials/tokens in events                    |
| Build admin application foundation                     | Complete                      | Shared layout, real account menu, unavailable dashboard and all planned module routes                          |
| Apply hosted migration                                 | Complete                      | Hosted versions, new fields, role separation, triggers and browser denial verified                             |
| Run auth and admin regressions                         | Complete                      | 42 automated cases passed, including six existing account regressions and responsive/accessibility checks      |
| Verify production compatibility                        | Complete                      | Type check, lint, production build, Wrangler dry run and local Workers-runtime security check                  |
| Confirm and assign owner's account                     | Awaiting account confirmation | No account selected or promoted; use docs/ADMIN_SECURITY.md                                                    |
| Deploy and verify live hosted callbacks/email          | Release step                  | No public deployment performed; configure restricted database login and server secrets first                   |
| Add administrator MFA                                  | Deferred                      | Explicitly excluded from the current task                                                                      |

## Acceptance checks

- [x] Unauthenticated admin documents redirect to admin login; APIs return 401.
- [x] Regular users receive 403 from admin documents and both admin API namespaces.
- [x] Public registrations default to user; attempts to set the role directly are rejected.
- [x] Ordinary account updates and plugin administrative endpoints cannot promote users.
- [x] Administrator login reaches the minimal dashboard and displays the verified identity.
- [x] HTTP-only cookies use Secure over HTTPS and SameSite=Lax.
- [x] Cross-origin and missing-Origin authentication mutations are rejected.
- [x] Excessive password attempts are rate limited with retry information.
- [x] Logout replay, expired sessions and revoked administrator sessions are rejected.
- [x] Bans and role demotion take effect on subsequent protected requests.
- [x] Direct server guard calls and encoded document paths do not bypass authorization.
- [x] Restricted runtime role cannot promote users or read audit history.
- [x] Forward migration preserves existing account/profile/session records and is rerunnable.
- [x] Operator assignment requires identity confirmation and rejects unverified accounts.
- [x] Existing verification, recovery, password changes and profile isolation still pass.
- [x] Hosted browser roles cannot access the private auth schema or audit table.

## Development sequence

| Order             | Milestone                                                  | Status                 | Dependency                                                                    |
| ----------------- | ---------------------------------------------------------- | ---------------------- | ----------------------------------------------------------------------------- |
| 1                 | Verify existing authentication and PostgreSQL              | Complete               | Existing account suite and hosted schema inspection                           |
| 2                 | Implement admin roles and authorization                    | Complete               | Admin plugin, database guard and reusable server authorization                |
| 3                 | Implement secure admin routes                              | Complete               | Document and API protection                                                   |
| 4                 | Create full admin layout and navigation                    | Complete               | Step 3 shared layout and nine protected workspaces verified                   |
| 5                 | Create company management schema                           | Complete               | companies_v1 migration tested and applied                                     |
| 6                 | Build company management                                   | Complete               | Registry workflows verified; imports remain deferred                          |
| 7                 | Build ATS configuration and connection testing             | Complete               | company_boards_v1, live provider checks and current 118-case regression       |
| 8                 | Integrate Greenhouse API                                   | Complete               | Temporary extraction/preview, accurate source mapping, current QA             |
| 9                 | Build deterministic job normalization                      | Local runtime verified | Emitted Worker recheck passes; hosted resource checks remain separate         |
| 10                | Store extracted jobs / ingestion verification              | Complete locally       | QA8-A1/A2/A3 fixed; hosted resource and deployment checks remain release work |
| 11                | Implement administrator job management and manual creation | Implemented            | Current final verification is in Phase 9 QA                                   |
| 12                | Integrate Lever and Ashby                                  | Complete locally       | Step 10: live global/EU/Ashby verification and shared pipeline QA pass        |
| 13                | Implement automatic synchronization                        | Not started            | Reliable ingestion                                                            |
| 14                | Add extraction monitoring and error handling               | Not started            | Provider execution and synchronization                                        |
| 15                | Test complete admin application                            | Not started            | Administration and ingestion milestones                                       |
| Later             | Develop customer discovery application                     | Deferred               | Stable admin and ingestion pipeline                                           |
| Separate decision | Migrate to proposed Next.js App Router structure           | Not started            | Explicit framework/deployment approval and auth regression verification       |

See ARCHITECTURE.md for implemented boundaries and the proposed Next.js target, and docs/ADMIN_SECURITY.md for operational instructions.
# Step 13 status — 5 December 2026

- [x] 13A: inspect the existing application and extend its taxonomy/schema.
- [x] 13B–13D: categories, families, stable roles, aliases, directional related roles, shared skills/profiles and merges.
- [x] 13E–13F: validated rules, contextual extraction, deterministic classification and existing-ingestion/worker integration.
- [x] 13G–13I: protected review, production tester, CSV transfer, idempotent seeds, impact-previewed backfill, overview and monitoring.
- [x] 120 authored acceptance cases, 25 service groups, three live ATS companies, 1,000 stored jobs/two consumers and 10,000 pure-engine benchmark.
- [x] 13J final regression acceptance: 245 passed, zero failed, nine intentional desktop-only skips; 28 controlled service groups and all 120 labelled acceptance cases pass. [Final QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_13.md).

Deployment/startup instructions and limitations are in [Step 13 implementation](../docs/STEP_13_IMPLEMENTATION.md). The earlier checklists above remain historical evidence.

