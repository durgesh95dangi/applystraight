# Historical document: docs/STEP_13_IMPLEMENTATION.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](STEP_13_IMPLEMENTATION.md.original.txt).

---

# Step 13 — Job Intelligence

Implemented 5 December 2026 within the existing React/Vite, Cloudflare Worker, Better Auth and PostgreSQL application. The independent Node/pg-boss worker remains the only background runtime. No framework migration, separate application, paid AI dependency or hosted deployment was introduced.

The implementation is complete locally with documented taxonomy/evaluation limits: 245 full regressions passed, zero failed and nine intentional desktop-only cases skipped. The final acceptance decision and exact verification outcomes are recorded in [Phase 13 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_13.md); that report is authoritative for completion status. The [requirements audit](STEP_13_REQUIREMENTS_AUDIT.md) maps the supplied brief to the implemented features.

## Inspection and execution

Inspected package configuration, architecture/project plans, existing migrations and seed bootstrap, Better Auth authorization/origin guards, admin routing/navigation/shared shadcn controls, company/job repositories, Greenhouse/Lever/Ashby adapters, source merging and normalization, ingestion/deduplication/effective values, pg-boss dispatch/recovery, monitoring, local PostgreSQL and Worker deployment/testing. There is no Docker deployment to extend. SQL repositories use `pg`; Kysely is installed, but replacing the repository layer would have been unnecessary.

Step 7 already owns `job_categories`, `job_roles`, stable text IDs and immutable normalization snapshots. Step 13 extends these records. Phases 13A–13I cover schema, management, aliases/relationships, skills, rules/extraction, classification/ingestion, review/tester, transfer/backfill and overview/monitoring. Phase 13J exercises the implementation and existing regressions.

## Completed behavior

- Categories and families: editable names/slugs/descriptions/status, category ordering, dependency-safe deletion, search, pagination and counts. Existing distinct family names are preserved during migration.
- Roles: stable IDs independent of mutable slugs; category/family validation, onboarding availability, classification settings, status, counts and safe merge. Stored legacy role/category pairs cannot be broken by moving a referenced role; use a destination role and merge.
- Role detail tabs: General, Title Aliases, Related Roles, Skills, Classification Rules, Associated Jobs and Activity History. Child changes are included in role/skill history. Recent jobs/history are bounded to 50 entries.
- Title aliases: exact, normalized or phrase matching, context phrases separated by `|`, priorities, status and overlap reporting. Canonical titles also provide bounded phrase evidence. Seniority and trailing levels are separate; original source titles remain stored unchanged.
- Directional related roles: 0–100 weights, per-role relevance threshold and enabled status. Expansion is one level and does not change a job's actual profession or trigger classification backfills.
- Shared skills: global categories, aliases, context, types, status, associations, merge, import/export and associated jobs/roles. Role profiles contain core/supporting/negative weighted indicators and optional mandatory evidence.
- Rules: bounded nested AND/OR groups, title/normalized title/description/department/company/provider/skill predicates, explicit assignment, score increase/reduction, exclusion and review. Regex is deliberately unavailable. Skill predicates require known active skill IDs. Exclusion wins; score and stable role ID determine ordering; close competing scores require review.
- Extraction: sanitized HTML, phrase/word boundaries, alias deduplication, contextual handling of Go/R/React, source/excerpt evidence, confidence and required/preferred section hints. Ordinary uses of those ambiguous words are excluded, including within technical descriptions.
- Classification: shared provider-independent production engine, configurable 70/30 initial title/skill weights, thresholds, primary/secondary roles, supporting and negative evidence, rule versions and taxonomy versions. Common skills cannot generate a role candidate without title or explicit administrator-rule evidence. Scores are heuristics, not calibrated probabilities.
- Review: unrecognized, ambiguous, low-confidence and failed jobs; manual primary/secondary roles and skill corrections, suggestion approval, rejection, explicitly approved alias creation, bulk corrections and selected reprocessing. A selected job can also be reviewed from its Jobs detail page.
- Protection: Step 13 corrections and existing Step 9 role/content corrections govern classification and survive scraping. Releasing a Step 13 override invalidates the fingerprint and queues automatic reprocessing.
- Tester: production engine with no job writes, showing normalized title, seniority, skills/evidence, candidate/assigned roles, aliases/rules, positive/negative/mandatory evidence, scores, review recommendation and future feed eligibility.
- Transfer: templates, CSV preview with rollback, create/update by stable ID, duplicate/conflict validation, row-level errors, valid-row partial imports, summaries, persistent paginated import activity and formula-safe exports.
- Backfill: preview before launch; all/unclassified/selected-role/outdated-rule/outdated-skill scopes; one active batch; processed/success/review/failure/duration/progress counts. Existing overrides remain authoritative.
- Overview: real role/skill/active-job counts, classification coverage, review/failure/queue totals, most common roles/skills, recent activity, backfill progress and settings. Background refresh retains in-progress forms.
- Monitoring: classification queue state, retries, abandoned attempts, failures, backlog and deduplicated failure alerts use the existing monitoring/worker health architecture.
- Matching readiness: `findMatchingJobs` applies eligible professions first, then mandatory experience/country/employment/workplace filters. Skills rank eligible results. Primary/secondary mappings are deduplicated and paginated. Customer onboarding and customer screens are outside Step 13.

## Files created

| Area | Files |
|---|---|
| Migration | `supabase/migrations/20261205010000_job_intelligence.sql` |
| Shared contracts/forms | `src/shared/intelligence.ts` |
| Admin screens | `src/admin/intelligence/IntelligencePage.tsx`, `JobIntelligenceSummary.tsx`, `intelligence.css` |
| Backend | `server/intelligence/engine.ts`, `repository.ts`, `service.ts`, `worker.ts`, `matching.ts`, `merge.ts`, `csv.ts`, `seeds.ts`, `seed-db.ts` |
| Commands | `scripts/seed-intelligence.mjs`, `scripts/verify-intelligence.mjs` |
| Tests | `tests/intelligence.spec.ts`, `tests/fixtures/intelligence-labels.ts` |
| Documentation/evidence | This guide, `docs/QA_REPORT_PHASE_13.md`, `qa/step13-services.json`, `qa/step13-regression-final.json`, `qa/step13-*-overview.png`, `qa/step13-*-tester.png` |

## Existing files modified

`package.json`; `scripts/migrate.mjs`; `scripts/test-worker.mjs`; `server/auth.ts`; `server/normalization/repository.ts`; `server/sync/worker.ts`; `server/monitoring/repository.ts`; `src/admin/AdminApp.tsx`; `src/admin/navigation.ts`; `src/admin/AdministrationPages.tsx`; `src/admin/jobs/JobDetails.tsx`; `src/admin/imports/CompanyImportPage.tsx`; `src/admin/desktop.css`.

Regression maintenance updates `tests/admin-foundation.spec.ts`, `tests/auth.spec.ts`, `tests/desktop-admin.spec.ts` and `tests/qa-phase-4-6.spec.ts` for implemented workspaces, exact authentication controls, dynamic navigation count and the existing redesigned dashboard. `tests/admin-completion.spec.ts` adds a real mobile viewport-width check while retaining its full worker/import journey. `tests/helpers/select.ts` selects the actual dropdown option through keyboard focus/Enter. `src/admin/imports/CompanyImportPage.tsx` retains its data across polling; `src/admin/desktop.css` anchors table scrolling containers so row labels cannot expand the mobile viewport. `src/components/auth/auth-card.css` received formatting only. Project/readme/task/changelog/schema/worker/admin documentation links to this implementation. No ATS adapter was forked or replaced.

## Database and migration

Migration key: `job_intelligence_v1`. The explicit ordered runner applies the SQL and seed atomically. No existing job is deleted. The old slug-equals-ID checks are removed, while primary IDs remain immutable through the existing actor guard.

The existing `job_categories` gains `display_order`; `job_roles` gains relational `family_id`, `onboarding_enabled` and settings. Added tables:

| Taxonomy/configuration | Classification/operations |
|---|---|
| `role_families` | `job_classifications` |
| `role_aliases` | `job_role_mappings` |
| `role_relationships` | `job_skills` |
| `skill_categories` | `classification_overrides` |
| `skills` | `classification_logs` |
| `skill_aliases` | `classification_tasks` |
| `role_skills` | `classification_batches` |
| `classification_rules` | `classification_batch_jobs` |
| `classification_settings` | |

Foreign keys, unique junction keys, one-primary-role and one-active-backfill indexes, override reference checks, status/weight checks and lookup indexes protect consistency. Browser roles have no table access. Configuration writes retain actor validation; the worker reads configuration and writes classification results. Classification logs are append-only for runtime roles. Role/skill merges move junctions, aliases, override references and relevant rules transactionally, retain the source ID as inactive and queue affected jobs.

Normalization snapshots stay synchronized when categories/roles change. Related-role changes update matching version only; skill/rule changes do not unnecessarily create identical normalization snapshots. Configuration reads use a consistent PostgreSQL snapshot.

Step 7 single-role normalization fields remain compatible with the existing source/effective-data workflows. Step 13 `job_role_mappings` is the authoritative primary/secondary classification used by the new role workspaces and future matching service. The Jobs detail page displays both the existing normalization data and the new Job Intelligence summary.

## Admin routes

All are under the existing protected admin layout:

| Route | Screen |
|---|---|
| `/admin/intelligence` | Overview, settings and backfill |
| `/admin/intelligence/categories` | Job Categories |
| `/admin/intelligence/families` | Role Families |
| `/admin/intelligence/roles` | Job Roles |
| `/admin/intelligence/roles/:id` | Seven role tabs |
| `/admin/intelligence/skills` | Skills Library and skill categories |
| `/admin/intelligence/skills/:id` | Skill configuration/aliases/associations/history |
| `/admin/intelligence/rules` | Classification Rules |
| `/admin/intelligence/review` | Classification Review; optional `job_id` |
| `/admin/intelligence/tester` | Production Classification Tester |
| `/admin/intelligence/transfer` | Import and Export |

## APIs and services

Base: `/api/admin/intelligence`. Every route authorizes the current administrator and uses the existing origin guard. JSON uses the existing bounded body reader. Configuration writes require the current `expected_version`.

- `GET configuration`, `overview`, `review`, `batches`, `activity`, `job/:id`.
- Collection `GET`/`POST`, detail `GET`/`PATCH`, and permitted dependency-safe `DELETE` for `categories`, `families`, `roles`, `aliases`, `relationships`, `skill_categories`, `skills`, `skill_aliases`, `role_skills`, `rules`.
- `POST roles/:id/merge`, `skills/:id/merge`.
- `POST test`, `override`, `approve`, `release-override`, `reprocess`, `impact`, `backfill`, `matching-preview`; `PATCH settings`.
- `GET template/:kind`, `export/:kind`; `POST import/:kind` with explicit preview/confirmation.

Backend boundaries: `classify`/`extractSkills`/`eligibleRoles`, `createIntelligenceRepository`, `createIntelligenceService`, `createClassificationWorker`, `findMatchingJobs`, `mergeIntelligence`, CSV transfer and owner-only seed bootstrap. Matching preview is admin-only; future customer endpoints must add user-owned preference storage and current-user authorization.

## Worker integration and recovery

Job insert/relevant title/description/department changes create transactional outbox intents. Existing Step 9 content/role override changes also enqueue. Existing source identity, deduplication, closure/reopening and publication logic remain in their original services. No classification request runs inside an ATS adapter or ingestion request.

The existing synchronization worker invokes classification after board/admin operations. It dispatches bounded intents into the existing pg-boss schema under queue `job-classification`. Intent generation distinguishes newer source changes from stale deliveries. Per-job locking, taxonomy coordination, native attempt fencing, a content/override fingerprint and atomic result/outbox settlement make replay idempotent. Native queue supervision recovers abandoned attempts; bounded retries expose failures to review/monitoring. Default batch size is 50, maximum 100; default attempts are three, maximum three. Processing is sequential per consumer, and deployment controls the number of worker consumers.

## Seed data and licensing

Fresh migrated counts: **27 categories, 25 families, 374 roles, 332 skills, 24 alternative title aliases, 164 role-skill associations and seven directional role relationships**. Canonical role names also match directly. The UX/UI role includes enabled UX Designer/UI Designer/Product Designer/Interaction Designer relationships with weights 100/100/95/85; visual, research and graphic alternatives are initially disabled.

This is an originally authored starter dictionary, not a redistributed O*NET/ESCO dataset. The skills count is deliberately below the suggested 1,000–2,000 target. There is no claim of exhaustive professional coverage or fabricated relationships to fill a quota. Administrator names, settings, deactivations and existing associations are not overwritten by repeated seeds. Future licensed taxonomy imports need an explicit provenance/license review.

## Limits and manual configuration

The starter dictionary needs expansion based on review outcomes; the current observed live coverage is recorded in QA. Synthetic acceptance agreement does not establish field accuracy. No independently human-validated production accuracy metric is displayed.

Rule conditions/actions and per-role advanced settings currently use validated JSON configuration forms; they require administrators to understand the documented operators, but no source change or redeployment. CSV chunks are limited to 500 rows/110 KB, with a 10,000-record limit per editable collection. Roles/skills are deactivated or merged to retain stable references. Associated-job/history tabs show the most recent 50 records. Matching uses strict country filters and leaves full remote-eligibility policy, durable customer preferences and customer ranking evaluation for Step 14. Retention/archival for long-running classification audit history should be configured with the existing database operations policy before large-scale hosted operation.

No new credentials are required. Existing migration-owner, web-runtime and dedicated worker database credentials keep their existing responsibilities.

## Deployment and local startup

1. Back up the target PostgreSQL database using the existing operations procedure.
2. Set the existing private migration-owner `DATABASE_URL`; run `npm run db:migrate`. It installs the additive schema and editable seeds atomically. Repeating the runner skips the recorded migration.
3. Optional future seed verification: `npm run intelligence:seed`, using migration-owner credentials. Do not run that command with the restricted web/worker role.
4. Build/check the application with `npm run lint`, `npm run build` and `npm run test:worker`. Deploy using the project's existing release workflow when authorized.
5. Restart the existing Node synchronization worker with its dedicated `SYNC_DATABASE_URL` (`npm run sync:worker`). It processes classification even when no company scraping schedule is due. No separate classification service is required.
6. Open Job Intelligence → Overview, preview **Unclassified jobs**, then start the backfill. Watch queue/review/error counts and batch progress. All/all-role/outdated-definition scopes are also available; overlapping batches are rejected.
7. Use the tester for changed aliases/rules/skills before launching an outdated-definition backfill. Related-role changes take effect in feed eligibility immediately and need no classification backfill.

For local development, stop and restart `npm run dev` so the existing persistent local database is migrated and the Node API reloads. Run/restart the existing local worker helper as documented in `BACKGROUND_WORKERS.md`. Hosted migrations, real-account promotion and public deployment were not performed by this implementation task.

## Step 14

Build authenticated customer preference storage and onboarding around stable role/skill IDs. Expose a user-authorized feed that reuses `findMatchingJobs`, completes remote/geographic eligibility semantics and measures ranking against independently reviewed real jobs. Add saved jobs and explainable matching only after the taxonomy review process has improved observed coverage. Resume parsing, subscriptions and paid AI remain separate decisions.
