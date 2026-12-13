# Historical document: PROJECT_PLAN.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](PROJECT_PLAN.md.original.txt).

---

# DirectApply implementation plan

## Step 14 (Customer Discovery) — Job Discovery, Search, Filtering and Personalized Matching

Complete locally, 6 December 2026: **GO for Step 15 company directory & saved jobs workflows**. Built zero-AI rule-based PostgreSQL job discovery and matching across `customer_search_v1` + `customer_search_perf_v1` (partial eligible/apply indexes, `pg_trgm`, GIN full-text, `GROUPING SETS` facets, `customer_matching_settings`, `customer_search_events`), `/api/jobs*` public search/recent/suggestions/facets + `/api/customer/jobs/recommended` + `/api/admin/intelligence/matching`, full guest & authenticated `/home` discovery (`For You` with `match_reasons` + separated `Broader & uncertain matches` + dynamic categories + `Recently discovered`), URL-synchronized `/explore` search/filters/mobile drawer/cursor pagination, and verified `137` Playwright E2E checks (`9` intentional skips, `0` failures), Worker/Miniflare runtime, `npm run lint`, `npm run deploy:check`, and `1k–100k` PostgreSQL benchmarks. See [Job Search Architecture](JOB_SEARCH_ARCHITECTURE.md), [Job Matching Rules](JOB_MATCHING_RULES.md), [Search Ranking Rules](SEARCH_RANKING_RULES.md), [Customer API Contracts](CUSTOMER_API_CONTRACTS.md), [Database Indexes](DATABASE_INDEXES.md), and [Phase 14 QA Report](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_14.md).

## Step 13 (Customer) — Customer Application Foundation, Authentication, Onboarding and Profile Management

Complete locally, 5 December 2026: **GO for Step 14 customer job discovery development**. Implemented customer PostgreSQL schema (`customer_foundation_v1` with RLS), `/api/customer/*` services & `is_customer_eligible` public projections, mobile-first `CustomerLayout` (`MobileBottomNavigation` `<768px`, `DesktopNavigation` `>=768px`), reusable customer UI library, public landing/legal/explore/companies foundations, protected 6-step save-and-resume onboarding, profile/preferences/settings management, SEO metadata (`robots.txt`, `sitemap.xml`), backend/RLS verification (`7/7` groups), desktop+mobile customer E2E (`6/6`), Worker smoke, `npm run lint`, and `125` regression checks (`0` failures). See [Customer Application Architecture](CUSTOMER_APPLICATION_ARCHITECTURE.md), [Customer QA Report](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_CUSTOMER_STEP_13.md), and [Customer Onboarding](CUSTOMER_ONBOARDING.md).

## Step 13 — Job Intelligence

Complete locally, 5 December 2026, on the existing taxonomy, PostgreSQL and pg-boss architecture. Management, skills/rules, shared classification, protected review/tester, transfer/backfill and monitoring are implemented. Final full regressions: 245 passed, zero failed, nine intentional desktop-only skips. All 28 controlled service groups, 120 labelled acceptance cases and three live ATS-company workflows pass. [Phase 13 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_13.md) records actual coverage and evaluation limits. See [requirements audit](../docs/STEP_13_REQUIREMENTS_AUDIT.md) and [implementation/deployment](../docs/STEP_13_IMPLEMENTATION.md). The local app/worker are running and the local migration preserves existing jobs; hosted release remains separate. Historical Steps 1–12 decisions below remain historical evidence.

## Final independent administrator QA — Steps 1–12

Completed 3 December 2026: **GO for customer development**. Passed 208 full regressions and four actual live acceptance specs (212/212), 64 controlled service groups, and 800 field comparisons across 40 real jobs. Executed clean/repeated CSV, independent workers, automatic scheduling, restart persistence, 10k/50k/100k stored-job load and 100–10k CSV profiles. Six defects fixed and retested. TypeScript, lint, build, emitted Worker, deployment dry run and dependency audit pass.

Evidence: [final report](../../QA-REPORTS/HISTORICAL/docs/FINAL_ADMIN_QA_REPORT.md), [cases](../../QA-REPORTS/HISTORICAL/docs/QA_TEST_CASES_STEPS_1_12.md), [traceability](../docs/PRD_TRACEABILITY_MATRIX.md), [readiness](../../QA-REPORTS/HISTORICAL/docs/CUSTOMER_APPLICATION_READINESS.md). Existing development data remains intact and the local application/worker are running. No Step 13 work was started. Historical phase results below remain unchanged.

## Step 12 — Monitoring, bulk company import and admin completion

Complete as of 2 December 2026. GO for customer development: 206/206 full regressions, 64/64 final affected checks, 30 controlled import/monitoring checks, 34 sync checks, 100–10,000-row benchmarks, limited live ATS imports/captured replay, production Worker/build/dry-run and zero npm advisories. Details: [Phase 12 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_12.md) and [final administrator QA](../../QA-REPORTS/HISTORICAL/docs/FINAL_ADMIN_QA_REPORT.md). No Step 13 work was started.

Requested 2 December 2026. Preserve the existing React/Vite/Cloudflare Worker web runtime and the verified Step 11 pg-boss/Node worker architecture. The current Step 11 baseline is 198 full regressions, 50 final affected checks, 34 recovery/lifecycle checks, real provider verification, benchmarks and passing build/packaging.

1. Add bounded CSV staging/mapping/validation, duplicate and official ATS detection, persistent preview/exclusions/preferences and confirmed background import. Reuse company/board repositories, connection testers and Step 11 synchronization. Fence worker writes, preserve inactive/existing data, make row outcomes and retries idempotent, and prevent imports from starving synchronization.
2. Add actual monitoring snapshots, provider/queue/worker/scheduler/freshness/quality statistics and persistent deduplicated alerts with acknowledgement/recovery. Extend the independent health check for database outages.
3. Complete protected user search/details/suspension/restoration/session revocation with final-usable-admin protection; add a safe append-only audit viewer, versioned global settings, bounded bulk company actions, maintenance and formula-safe exports. Replace remaining core placeholders.
4. Add import/monitoring/security/recovery/browser tests, 100–10,000-row synthetic benchmarks, limited live public-provider verification, full Steps 1–12 regressions and production Worker checks. Publish the requested operational guides, Phase 12 QA, final admin QA and customer-development decision. Do not implement Step 13, customer features, AI, MFA or paid infrastructure.

## Step 11 — Automated synchronization

Requested 1 December 2026. Step 10's provider, ingestion, security and build evidence is recorded in Phase 10 QA. Keep the web runtime and its manual workflows; add an independent Node process backed by pg-boss 12.40 and the existing PostgreSQL database.

Complete as of 2 December 2026: 198/198 full regressions, 50/50 final affected checks, 34 controlled recovery/lifecycle checks, live-provider imports, 10–1,000-board benchmarks and lint/build/Worker checks pass. GO for Step 12 development; hosted release gates remain in [Phase 11 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_11.md) and TASKS.md.

1. Add default-disabled settings, transactional enqueue intents, logical runs, worker identities, fenced leases, source observations and lifecycle metadata. Initialize pg-boss through the trusted migration runner. Give the worker a separate database role.
2. Dispatch intents atomically into pg-boss. Schedule due boards with database coordination, enforce distributed board/global/provider limits, recover abandoned attempts, and fence every ingestion transaction.
3. Reuse existing adapters, normalization and ingestion. Track identities independently of mapping. Reconcile only reliable complete snapshots; require repeated missing observations, elapsed time and explicit anomaly approval. Preserve overrides, publication and duplicate decisions.
4. Add protected scheduling, Sync Now, cancellation, retry, anomaly review, queue/history/settings/worker monitoring and dashboard controls.
5. Execute isolated database, queue, crash/concurrency, browser/security/regression tests, limited live GET verification and synthetic benchmarks. Record actual outcomes and remaining gates in Phase 11 QA. No hosted deployment or Step 12 work.

## Step 10 — Lever and Ashby extraction

Implementation and local verification are complete; actual live-board, benchmark, regression and Worker evidence and the Step 11 development decision are in [Phase 10 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_10.md). Hosted deployment/resource checks remain release work.

Requested 1 December 2026. Steps 8/9 baseline is verified by the preceding 172/172 full regressions, 54/54 affected checks, emitted Worker smoke and populated migration/replay checks. Preserve the existing React/Vite/Worker/Better Auth architecture.

1. Verify current official provider contracts and limited live public responses. Lever uses region-specific endpoints and skip/limit; its undocumented createdAt does not certify publication. Ashby supports includeCompensation=true, listed eligibility, last-published dates, stable posting URL identities and base-salary components.
2. Extend the shared adapter runner with bounded pagination, partial-page failure retention, eligibility counters and timing/request metrics. Keep mapping and provider behavior in adapters.
3. Preserve meaningful structured geography, complete descriptions and independent base-salary ranges through shared normalization/private source storage. Add only the additive eligibility-counter migration.
4. Enable registry-driven preview/normalize/import actions for both providers, and show real board storage/history on integrations. Reuse current management, overrides, visibility and duplicate suppression.
5. Execute fixtures, shared pipeline/browser/security/concurrency checks, limited live public-board imports into an isolated database, actual 100/500/1k/5k benchmarks, full Steps 1–9 regression, lint/build/Worker checks and Phase 10 documentation with a Step 11 decision.

No synchronization, automatic closure, application submission, private employer APIs, new provider, customer feature or hosted deployment is included.

## Step 9 — Administrator job management

Requested 30 November 2026; implementation and verification continued 1 December 2026 (Asia/Kolkata). QA8-A1/A2/A3 are fixed with permanent regression coverage. The five implementation stages below are implemented; final release status and evidence are maintained in [Phase 9 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_9.md). The existing React/Vite/Worker/Better Auth architecture is retained. No hosted data or deployment changes are part of this implementation.

1. Add persistent typed overrides/history, source-change conflict flags, indexed effective job values/locations, manual source attribution, reversible canonical duplicate groups, review issues and protected activity logs. Keep original/normalized/effective layers distinct.
2. Implement one effective resolver and server publication/eligibility policy, transactional writes with optimistic job versions and ingestion integration. Reuse the normalization engine for manual input and stored re-normalization; no provider fetch for re-normalization and no observation-date changes.
3. Add protected manual CRUD, overrides, lifecycle/visibility, review, duplicates and bounded partial-success bulk APIs. Source identity/raw ATS data remain immutable; preserve administrative decisions on imports.
4. Extend the existing Jobs module with real counts, advanced search/filter/sort/pagination, details/tabs, safe forms/suggestions, duplicate comparison, quality queue, bulk confirmations, company integration and dashboard activity.
5. Run database/security/concurrency/API/browser regressions, Worker checks, build/lint and actual 1,000/10,000/100,000-row listing/filter/bulk benchmarks; publish the Phase 9 QA report and Step 10 decision.

No new extraction providers, scheduled workers, automatic closure, customer APIs, AI, permanent deletion or MFA are introduced.

## Step 8 — Permanent storage and ingestion

Historical Step 8 plan, requested 30 November 2026. Its three later audit findings are now fixed by the Step 9 implementation. The previously OS-blocked Worker smoke test passes. Hosted resource verification remains separate.

1. Add relational jobs/locations/departments/salary, private latest source payload, ingestion-run lease and duplicate-candidate tables. Enforce source identity/company-board/provider relationships, status/monetary constraints and backend-only access.
2. Implement canonical source/business hashing, field-presence-aware accepted-source merging, stale-observation rejection, atomic batch upserts/relationships and no-op observation updates. Preserve IDs, first discovery, platform visibility and publication semantics.
3. Reuse extraction and one normalization snapshot for manual live imports or server-owned temporary previews. Track all qualified attempts, bounded batches, durable per-board/global leases, counters, partial failures and abandoned-run recovery. Never trust job payloads from the browser.
4. Add explicit permanent Import Jobs actions/results, read-only server-paginated stored jobs, company jobs/manual ingestion history, and real dashboard counts using Asia/Kolkata discovery-day boundaries.
5. Run unit/database/concurrency/security/end-to-end/regression tests, bounded insertion/update/no-op/duplicate/query-plan benchmarks and limited public Greenhouse verification in an isolated database. Publish actual evidence and a Step 9 decision. Track the three current correctness gaps and hosted resource checks; do not deploy or modify real data during local QA.

Step 9 editing/publishing/duplicate-review controls, automatic closure, scheduling, new extraction providers, customer discovery and new infrastructure remain outside this task.

## Step 7 — Universal normalization

Implement on the existing React/Vite, PostgreSQL and Cloudflare Worker runtime. Reuse Better Auth guards, parameterized SQL, transactional migrations, shared types and the admin theme. The detailed acceptance checklist is tracked in `TASKS.md`; `TASK_TRACKER.md` will link to that canonical tracker.

1. Define provider-independent extracted/normalized contracts, taxonomy and bounded dictionaries. Add additive configuration tables, idempotent seeds and atomic immutable configuration versions.
2. Implement deterministic title, role, seniority, geography, workplace/eligibility, employment, department, description, compensation, date/URL and quality modules. Compile and index rules once per batch; reject unsafe patterns and conflicting rules.
3. Add protected configuration/version APIs, an actual-engine playground and temporary extraction normalization. Use a bounded five-minute per-isolate cache of original extracted rows; no provider refetch or permanent jobs table. Cache misses require a new extraction and are explicit in the UI.
4. Replace the normalization placeholder with overview, taxonomy, location/employment mappings, rule editor/test/history, playground, normalized preview filters/details and temporary unclassified review.
5. Verify unit/database/API/security/browser integration, 100/1,000/10,000-job benchmarks, existing regressions, Worker packaging, TypeScript/lint and production build. Document contracts, datasets, scoring, actual results, limitations and Step 8 decision.

Permanent storage, job deduplication, lifecycle, background synchronization, additional extraction providers, customer features and AI remain outside Step 7. Hosted migrations/deployment are separate operations; this implementation uses isolated local QA databases.

## Current verification status

Historical Steps 7/8 suites passed 118 and 146 cases respectively. The later Step 8 audit found department/team hash collisions, generic timestamp regression and missing empty-result eligibility checks; all three are now fixed with permanent coverage. Current Step 9 evidence and the Step 10 decision are in [Phase 9 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_9.md). The Worker smoke passes without security-policy changes. Hosted migration/deployment and resource measurements remain separate release work.
