# Historical document: CHANGELOG.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](CHANGELOG.md.original.txt).

---

# Changelog

## 2026-12-06 — Customer Step 14: Job Discovery, Search, Filtering & Personalized Matching

- Added additive migrations `20261205030000_customer_search.sql` (`customer_search_v1`) and `20261205040000_customer_search_perf.sql` (`customer_search_perf_v1`) with partial eligible/apply indexes, trigram GIN indexes, effective full-text search index, `public.customer_matching_settings`, and RLS-isolated `public.customer_search_events`.
- Implemented centralized eligibility and safe DTO projection (`server/customer/eligibility.ts`), public PostgreSQL search/filter/suggestion/recent services (`server/customer/search.ts`, `server/customer/public-service.ts`) with two-stage ID slicing and single-pass `GROUPING SETS` facets, public-only 10s cache with `/api/admin/*` invalidation (`server/customer/cache.ts`, `server/auth.ts`), and `GET/PATCH /api/admin/intelligence/matching`.
- Implemented deterministic zero-AI personalized recommendations (`server/customer/matching.ts`, `GET /api/customer/jobs/recommended`) normalizing across active preference dimensions, matching effective `remote_eligibility` & macro-regions (`Europe`, `EMEA`, `North America`, `APAC`, `LATAM`), excluding mismatched geographic restrictions, and isolating uncertain matches in `broader_matches`.
- Implemented guest & authenticated `/home` (`src/customer/CustomerHomePage.tsx`) and URL-synced `/explore` (`src/customer/ExplorePage.tsx`) using dynamic PostgreSQL facets, live suggestions, mobile bottom filter drawer (`h-12 min-h-12`), cursor pagination, and transparent `JobCard` explanations; moved `/home` to public/customer routing while keeping `/onboarding`, `/saved`, and `/profile*` strictly protected.
- Verified with `npm run lint`, `npm run deploy:check`, `npm run test:customer`, `npm run test:worker`, `scripts/verify-step14-search.mjs` (`1k–100k` benchmarks), `137` desktop/mobile Playwright E2E checks (`0` failures), and Phase 14 technical & QA documentation.

## 2026-12-05 — Customer Step 13: Customer Application Foundation, Authentication, Onboarding and Profile Management

- Added additive migration `20261205020000_customer_foundation.sql` (`customer_foundation_v1`) creating `customer_profiles`, `customer_job_preferences`, `customer_preferred_roles`, `customer_preferred_locations`, `customer_preferred_workplace_types`, and `customer_preferred_employment_types` with strict `directapply.customer_id` PostgreSQL RLS isolation and non-destructive registration trigger/backfill.
- Added validated `/api/customer/*` services (`server/customer/service.ts`, `server/customer/repository.ts`, `src/shared/customer.ts`) covering session bootstrap (`GET /api/customer/session`), profile & preferences CRUD, save-and-resume onboarding (`PATCH /api/customer/onboarding`, `POST /api/customer/onboarding/complete`), active role/ISO location taxonomy lookups, and `is_customer_eligible` public job/company projections without internal admin/ATS data.
- Built lazy-loaded responsive customer routes (`src/customer/CustomerApp.tsx`) separating public routes (`/`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/privacy`, `/terms`, `/explore`, `/companies`) and protected customer routes (`/onboarding`, `/home`, `/saved`, `/profile`, `/profile/edit`, `/profile/preferences`, `/profile/settings`), plus `public/robots.txt` and `public/sitemap.xml`.
- Built reusable shadcn/Inter token-compliant customer UI components (`CustomerHeader`, `MobileBottomNavigation` `<768px`, `DesktopNavigation` `>=768px`, `JobCard`, `CompanyCard`, `EmptyState`, `ErrorState`, `LoadingSkeleton`, `OnboardingProgress`, `SearchableCombobox`, `MultiSelect`, `PreferenceSelector`, `ConfirmationDialog`).
- Added automated verification (`scripts/verify-customer.mjs`, `tests/customer.spec.ts`) and architecture, schema, user flow, design system, security, and Step 13 QA documentation ([Customer QA Report](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_CUSTOMER_STEP_13.md)).

## 2026-12-05 — Step 13 Job Intelligence

- Extended the existing stable taxonomy with families, title aliases, directional relationships and shared skills/profiles.
- Added validated rules, contextual extraction, explainable primary/secondary classification and transactional ingestion intents processed by the existing pg-boss worker.
- Added protected corrections, classification tester/review, safe merges, CSV preview/import/export, impact-previewed backfills and real coverage/queue monitoring.
- Added an original starter dictionary, 120 explicit acceptance labels, real three-provider verification and concurrent-worker benchmarks. [Implementation](../docs/STEP_13_IMPLEMENTATION.md) and [QA acceptance status](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_13.md).

## 2026-12-04 — Add Company recurring schedule defaults

- Added editable company scheduling fields to Add Company, defaulting to enabled twice-daily runs at 09:00 and 21:00 Asia/Kolkata. Reused the same shadcn fields in the company Synchronization form.
- Added a database creation trigger so API and CSV-created companies receive a company-owned default schedule. Existing company schedules are preserved.
- Connected optional create-form overrides to the backend with atomic company/schedule validation and persistence. Invalid schedules roll back the company creation; disabled schedules have no next-run timestamp.

## 2026-12-04 — Company-only scraping controls

- Removed the global scheduling UI/API, pause/default interval, legacy board scheduling fallback and board mutation endpoints. The scheduler and worker honor only enabled company daily schedules.
- Removed bulk scraping/scheduling actions and CSV import auto-scraping preferences. Imported boards can be verified without fetching and storing jobs; each company owns its recurring times and Sync Now action.
- Updated monitoring, dashboard status, worker health, migrations and verification fixtures for company scheduling. Existing company schedules and permanent jobs are preserved.

## 2026-12-04 — Company scraping KPIs

- Added company-scoped metrics for unique stored ATS jobs, first discoveries in the rolling last 24 hours, and successful/failed board synchronization runs completed in the last 24 hours.
- Displayed four equal-height KPI cards above the company tabs with shared shadcn cards, gray information icons and explanatory tooltips. Manual jobs, repeat imports and nonterminal retries do not inflate the counts.
- Kept tooltip widths fixed at 320px with viewport limits.

## 2026-12-04 — Company daily synchronization schedules

- Added company-level recurring daily times, timezone selection, once/twice/three-times presets, next-run display and company Sync Now. Company schedules apply to existing and newly added eligible ATS boards.
- Added persistent schedule storage, validated/versioned administrator APIs, audit events, timezone-aware next-run computation and scheduler/worker support. Preserved manual runs, emergency pause, queue deduplication, retries and existing job lifecycle protections.
- Removed the global default interval field from system controls and replaced board scheduling forms with the company schedule. Preserved legacy API compatibility until a company schedule is configured.
- Fixed missing 24px separation between summary cards and nested ATS/table cards throughout the administrator workspace.

## 2026-12-03 — Rolling 24-hour job discovery KPI

- Added the backend `discovered_24h` count to administrator job statistics and displayed “Jobs explored · last 24 hr” as the fifth dashboard KPI. Counts unique first discoveries, including manual jobs, without recounting older jobs after updates.
- Changed filled info icons to a neutral gray design token and adjusted the five-card dashboard layout.
- Tested jobs just inside/outside the rolling window, repeat observations and edits, dashboard API/UI values and the computed gray icon fill.

## 2026-12-03 — Admin overlap and whitespace corrections

- Isolated admin filters from public form direction, increased field/control gaps and allowed page headings and sort controls to wrap.
- Corrected company/job detail tab heights and wrapping, stacked job facts consistently and separated pagination and explanatory content from tables.
- Kept required markers inline and gave administrative text areas a useful editing height.
- Extended the desktop screen audit with form/tab collision checks and company/job editing screens.

## 2026-12-03 — Desktop admin information hierarchy

- Reduced company, job, ATS, synchronization, import, normalization, user, monitoring and audit tables to key fields and one action column. Kept secondary information in existing details pages or shared shadcn details panels.
- Consolidated Jobs, Normalization and Synchronization summaries; made provider statistics optional and removed the repeated dashboard quality count.
- Added consistent table padding, bounded content, section spacing, wrapping normalization tabs and a three-column Settings form. Converted ingestion history, rule and taxonomy lists into tables.
- Added a desktop screen audit at 1280, 1440 and 1920px, details-panel keyboard checks and screenshot evidence under `qa/evidence/admin-ux/`.

## 2026-12-03 — Centered authentication cards

- Adapted login and signup to the supplied centered-card reference with a subtle square-pattern background, DirectApply branding, Inter and shared shadcn controls. Admin login, verification and password recovery use the same card structure.
- Added keyboard-accessible password visibility buttons with separate input labels. Preserved existing email/password registration, verification, recovery and administrator access checks.
- Added desktop screenshots and acceptance checks for card alignment, typography, input sizing, footer navigation and password visibility.

## 2026-12-03 — Shared shadcn components and DirectApply design tokens

- Replaced admin native controls and direct Radix usage with shared shadcn components. Every form dropdown uses the shared shadcn Select composition; action menus use DropdownMenu.
- Centralized admin light/dark colors, portal styling, control sizes, borders and shadows in `src/theme.css`. Fixed collapsed navigation spacing, active styles and icon targets, and used the shared Sidebar components.
- Added `npm run ui:check` to linting and documented the [design system](../docs/DESIGN_SYSTEM.md). Desktop tests cover dropdown keyboard behavior, submitted empty values, staged filters, bulk confirmations and sidebar accessibility.
- Loaded Inter through Google Fonts CDN as the only font family across public pages, admin controls and portals. Removed legacy serif/system font declarations and the unused local font stylesheet; allowed the two specific Google Fonts origins in the production font policy.

## 3 December 2026 — Desktop administrator redesign

- Added a shared accessible right-side filter panel for Companies and Jobs, staged filter edits, applied chips, URL persistence, visible search/sort and footer page size.
- Made company bulk actions selection-dependent, with scoped exports, review dialogs, frequency presets/custom intervals and large-selection confirmation.
- Reduced the dashboard to four primary metrics and compact synchronization, attention, provider and activity panels. Added QA/local environment badges and the actual global scheduling-pause state.
- Standardized desktop spacing, table scrolling/sticky headers, control sizes, focus behavior and readable activity labels. Preserved company/board/job data and existing backend authorization.
- Passed 51 affected desktop checks and six final interaction/accessibility retests, lint/type checks, production build and emitted Worker checks. Captured Dashboard, Companies and Jobs at 1280/1440/1920px; evidence is in `qa/evidence/desktop-redesign/`.

## 3 December 2026 — Independent final administrator QA

- Completed actual four-board administrator journeys, clean/repeated CSV, real-account security, independent scheduler/workers and restart checks. Passed 212 acceptance cases, 64 controlled groups and 800 field comparisons; published ten reports and sanitized evidence.
- Accepted Ashby null optional remote indicators; increased bounded extraction responses to 16 MiB for large Greenhouse boards, retaining aggregate/resource guards.
- Fixed ambiguous country inference, provider preview labels, user-action feedback and mobile company-name readability.
- Isolated QA optimizer caches, improved test teardown diagnostics and restarted the development app/worker with existing records intact.

## 2 December 2026 — Step 12

- Added staged CSV company imports with mapping, preview, exclusions, explicit confirmation, background history and recoverable processing. Reused ATS validation and the shared extraction/normalization/ingestion queue for initial synchronization.
- Added bounded company actions, private formula-safe exports and maintenance for temporary artifacts.
- Added actual infrastructure/provider/queue/freshness/quality monitoring, persistent deduplicated alerts and recovery, plus independent database-outage health checks.
- Completed users, audit logs, platform settings and dashboard operations. Protected the final usable administrator and fenced worker company writes against expired leases and revoked requesters.
- Added additive admin_completion_v1 migration, Step 12 integration/browser/benchmark/live-provider checks, operational guides and final administrator QA.
- Updated the vulnerable transitive WebSocket dependency through a narrow ws 8.23.1 override; final npm audit reports zero advisories.

## Step 11 — 1 December 2026

- Added a pg-boss PostgreSQL queue, independent Node worker/scheduler, additive settings/run/worker/observation migrations and a separate worker SQL principal.
- Reused all provider pipelines with complete identity observation, conservative missing-job closure, anomaly cohort approval, reopening and eligible-new-job publication policy.
- Added transactional dispatch/settlement, native and application lease fencing, priority synchronization, cooperative cancellation, idempotent crash recovery and bounded retention.
- Added protected global/board settings, Sync Now, filters/history/details, worker health, dashboard metrics and operational/deployment documentation.
- Fixed active lease-token exposure, expired-lease revival, native priority mismatch and mobile checkbox/table layout. Actual tests, live-provider imports and benchmarks are recorded in Phase 11 QA.

## 1 December 2026 — Step 10 Lever and Ashby

- Added Lever global/EU and Ashby provider adapters through the shared extraction/normalization/ingestion/management pipeline, with bounded pagination, honest timestamps, stable identities and explicit unlisted exclusions.
- Preserved complete meaningful descriptions, multiple/structured locations, employment/workplace and independent base compensation; raw originals, equity/bonus and unsupported data remain private. Sanitized mapped markup prevents duplicated provider HTML exceeding source input bounds.
- Added provider capabilities, shared preview details, real board stored-job/latest-import facts and automatic refresh after import; preserved all administrator corrections, publication and duplicate decisions.
- Added the excluded-record history migration, synthetic and limited live verification harness, new mapping/pipeline/browser/security cases and Worker checks. All 192/192 full regressions pass; final evidence and Step 11 decision are in [Phase 10 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_10.md).
- No hosted data/deployment, scheduling, automatic closure, customer features, private employer API, application submission, AI or MFA was added.

## 1 December 2026 — Step 9 administrator job management

- Added manual job creation/editing with shared normalization, explicit corrections, duplicate warnings, multi-location/salary editing, source attribution and real UUID identity.
- Added indexed effective data, advanced listings, seven-tab details, private source viewing, typed persistent overrides/history/conflicts, publishing/eligibility, manual lifecycle, quality review, stored re-normalization, bounded bulk actions and protected activity.
- Added reversible duplicate review and flat canonical groups preserving original records; integrated company jobs and real dashboard publication/eligibility/activity.
- Fixed all three Step 8 audit findings: department/team relationship hashes, generic source timestamp watermarks and empty-import eligibility rechecks. Added permanent regression coverage.
- Added populated Step 8 upgrade/replay checks, management API/security/concurrency/browser coverage, Worker smoke coverage and actual 1k/10k/100k listing/filter/bulk benchmarks. All 172/172 full regressions and 54/54 final affected checks pass; GO for Step 10 development. Evidence: [Phase 9 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_9.md).
- Updated schema, management, override, publication and duplicate policies, architecture, plan and task trackers. No hosted migration/deployment, new extractor, customer API, scheduling, MFA, AI or permanent deletion was performed. Earlier OS-blocked runtime snapshots below are historical; current emitted Worker checks pass.

## 30 November 2026 — Step 8 permanent ingestion

- Added additive relational job/locations/departments/salary tables, private latest source payloads, durable manual run leases/history and potential duplicate pairs. Composite FKs, source uniqueness, immutable identity/discovery/visibility and backend-only access protect storage.
- Added provider-independent bounded transactional upserts, deterministic business hashes, stale-source rejection, field-presence-aware preservation/removal, relationship replacement, row-failure isolation and accurate committed counters.
- Connected explicit live and actor-bound normalized-preview imports to the shared extractor and one normalization snapshot; added read-only global/company jobs, manual ingestion history and real stored/active/discovery-day dashboard counts.
- Added database/security/concurrency/rollback/browser regressions, limited live Greenhouse ingestion, 100–10,000-job benchmarks and 100,000-row query-plan verification. Updated schema, ingestion, deduplication, tracker and QA documentation.
- Production build and packaging pass. Windows Application Control still prevents the Worker runtime smoke test, so the Step 9 decision remains NO GO pending environment resolution and runtime/resource verification. No hosted migration, deployment or Step 9 control was added.

## 30 November 2026 — Step 7 normalization

- Added a deterministic provider-independent normalization engine, private/public job contracts, quality/provenance, safe HTML, and conservative role/location/remote/employment/salary/date handling.
- Added 20 categories, 76 roles, 161 seed rules, additive configuration migration, immutable versions, idempotent bootstrap, protected atomic edits and audit events.
- Replaced the normalization placeholder with real overview, taxonomy/rule editors, matcher testing, playground and temporary review. Greenhouse normalization reuses a bounded original-source memory sample and preserves extraction completeness without refetching.
- Added 20 desktop/mobile test executions; the full suite passes 118/118. Added reproducible offline benchmarks, schema/rule/dataset/license documentation and the Step 7 report.
- Production build, type/lint and Wrangler packaging pass. Windows Application Control blocks the local Cloudflare runtime; its check remains unverified and the Step 8 decision is NO GO pending that gate. No permanent jobs, hosted migration/deployment, background infrastructure or AI was added.

## 30 November 2026 — Steps 4–6 QA

- Audited company management, ATS configuration and Greenhouse temporary extraction against the existing React/Vite and Cloudflare Worker runtime. See [QA report](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_4_6.md) for executed tests, evidence, limitations and the development decision.
- Fixed duplicate posting IDs incorrectly inflating extraction counts and reporting a complete source snapshot. Duplicate rows are now skipped with a warning and a partial result.
- Added an explicit accessible label to the preview Department filter while preserving its existing browser regression assertion.
- Added complete company-to-preview UI coverage, post-fetch authorization/configuration revalidation, status recovery, cross-instance extraction limits, hostile input/HTML and record-limit checks. Extended company/integration layouts and board form/preview checks to all six requested widths.
- Added opt-in public ATS verification/performance and isolated database restart scripts. No new dependency, migration, hosted data change or deployment was introduced.
- Corrected README, architecture and task-tracker descriptions of implemented Greenhouse extraction. Permanent job storage, Step 7 normalization and other deferred features remain outside this change.
