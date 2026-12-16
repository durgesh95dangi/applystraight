# Job pipeline: identity-based newness, listing index, adaptive schedules

Decided by Durga on 11 December 2026. Rationale and competitor research: [recommendation doc](https://claude.ai/artifact/DQNP6wHchRjVHcdTshKjWQ).

## No job deletion

`server/sync/worker.ts` no longer calls `prune_expired_jobs`, and migration `20261211010000_keep_jobs_no_pruning.sql` makes that function a no-op returning 0. Jobs stay in `public.jobs` and are closed only when they disappear from complete snapshots (existing lifecycle rules). Re-enabling any deletion needs Durga's approval. Before this, the 09:00 IST prune deleted every job first seen before the cutoff, which is why counts went from 20 to 0 each morning.

## New = unseen job ID

`server/jobs/admission.ts`: an ID not stored for the board is new. The posting date only filters stale listings via `publicationWindowDecision(value, now, maxAgeDays)` (rolling, no 09:00 calendar day):

- `NEW_JOB_MAX_AGE_DAYS = 30` normally, `BASELINE_MAX_AGE_DAYS = 7` on a board's first sync and, forever, for any listing first recorded on a baseline run (`job_listings.is_baseline`), so a newly added company's back catalogue never appears as new.
- Unknown dates are admitted (Lever without `createdAt`, HTML pages). Constants are in `src/shared/jobs-discovery.ts`.
- `policy.decide(source, company, now, { baseline })`. Baseline is computed in `server/jobs/repository.ts` and `server/jobs/service.ts` (forecast).

"24h" counts (`server/companies/repository.ts`) and the customer `24h` filter (`server/customer/search.ts`) are a rolling 24 hours on `first_seen_at`.

## Listing index (`public.job_listings`)

Migration `20261211020000_job_listings_and_tiers.sql`; code `server/jobs/listings.ts`. One thin row per board + external ID for every listed job of every role: title, `title_key` (normalized title), URL, location, posting date, first/last seen, `closed_at`, `is_baseline`, `role_ids` (title-only classification against all enabled roles), `classified_version`. Never deleted.

- The worker calls `listings.record()` after extraction and before ingestion. Complete snapshots close listings that are no longer listed.
- `listings.reclassify()` runs in the worker's retain loop: when the taxonomy version changes, stored open titles are reclassified in batches of 2,000, and companies with newly matching, not-yet-imported listings for an import-enabled role get `next_run_at = now` (backfill without re-scraping everything).
- `isBaselineBoard(db, boardId)` is exported for the extraction engine (see EXTRACTION-METHODS.md for how Greenhouse uses the index to skip detail requests).

## Unmatched titles

Admin: Job Intelligence → Jobs by role (`/admin/intelligence/role-jobs`). API `GET /api/admin/intelligence/role-jobs?q=&category=&status=on|off|all&sort=jobs_24h|jobs_7d|jobs_month|jobs_total|open_jobs|companies|name&dir=asc|desc&page=` (admin only, 50 rows a page) counts jobs per role from `job_role_tags` (the role customers see) joined to `jobs.first_seen_at`: last 24 hours, last 7 days, this calendar month (UTC), all time, open now (`source_status='active'`) and distinct companies. `summary` gives the same windows for all jobs plus how many have a role. Unknown sort or status values fall back to `jobs_24h` and `on`. On local data (21,513 jobs) the query takes about 0.2 s.

Admin: Job Intelligence → Unmatched Titles (`/admin/intelligence/unmatched`). API `GET /api/admin/intelligence/unmatched-titles?q=&page=` lists open listings whose title matched no role, grouped by `title_key`, most common first. "Add alias" creates a normalized title alias through the existing aliases API, which bumps the taxonomy version and triggers reclassification.

## Adaptive per-company schedules

> Superseded 15 Dec 2026 by the posting score, grades and two scan workers: see `SCAN-SCHEDULE.md`. Tiers no longer decide when a company is scanned.

`company_sync_schedules` gained `frequency_mode` (`adaptive` | `fixed`), `tier` (`busy` 8 h, `normal` 12 h, `quiet` 24 h, `dormant` 72 h), `tier_override`, `new_jobs_14d`, `tier_updated_at`.

- `directapply_auth.next_company_run(mode, tier, zone, slots, after)`: fixed uses the old wall-clock `daily_times`; adaptive uses the tier interval with ±10% jitter. Used by the scheduler in `server/sync/repository.ts`.
- `directapply_auth.refresh_company_tiers()` runs from the worker every 6 hours: 10+ new (non-baseline) listings in 14 days = busy, 2–9 = normal, none in 30 days after 30 days of tracking = dormant, otherwise quiet.
- The migration made companies on the old 09:00 + 21:00 default adaptive, kept custom times as fixed, and spread adaptive `next_run_at` over the next 12 hours.
- Admin company sync settings have a Frequency field: Automatic, a pinned tier, or Fixed daily times (`src/admin/companies/CompanyScheduleFields.tsx`; API key `frequency` in `server/sync/company-schedules.ts`).

## Verification (11 December 2026)

TypeScript passed on the device. In a Linux container with a copy of the code: all migrations applied to a fresh PostgreSQL 16 and re-ran idempotently; a standalone script exercised `listings.record` (baseline flag, closing missing listings, title roles), `reclassify`, tier refresh (2 new listings → normal), `next_company_run` jitter, the no-op prune, the admission age rules and worker-role grants; `scripts/verify-sync.mjs` passed all 36 checks after updating its retention assertion to expect jobs to be kept (`verify-sync-edges.mjs`). The script exited with code 1 afterward due to an unhandled "terminating connection due to administrator command" pool error during teardown. Browser/Playwright tests and the admin UI were not run.

## Auto-publish completeness rule (11 December 2026)

Durga chose the recommended set. Migration `20261211030000_auto_publish_requirements.sql` turns the global `publication_policy` to `auto` and stores `publication_requirements` in `sync_settings.configuration` (`role` and `location` on; `employment_type`, `seniority`, `no_open_warnings` off).

- Always required (unchanged, `publicationErrors` in `server/jobs/effective.ts`): title, official apply URL, description, active, not a duplicate, not blocked.
- Extra requirements become SQL in `server/jobs/publication-rules.ts` `publicationRequirementSql()`. Location = workplace type remote or at least one normalized location.
- `server/sync/worker.ts` reconcile now publishes every draft on the run's board that was never published and never admin-edited and meets the rule, not only jobs created by that run. The migration relaxes `guard_job_write` to match (`old.board_id` = the run's board and `old.published_at is null`).
- Admin: Synchronization → Overview → Auto-publish card (`src/admin/AutoPublishSettings.tsx`) with the switch, checkboxes and counts of drafts missing each field. API `GET/PATCH /api/admin/sync/publication`. Boards with `sync_board_settings.publication_policy='draft'` stay manual.
- Held jobs keep the existing review warnings ("No classified role", "Location is missing or ambiguous").

Verification: migrations applied to fresh PostgreSQL 16; requirement and held-count SQL ran as the worker and server roles; `scripts/verify-sync.mjs` passed 36/36 and exited 0. UI not run in a browser.

## Schedule guard speed fix (11 December 2026)

On Durga's database, the first tier refresh touched ~6,700 schedules and kept the worker busy for about 5 minutes. The cause was `guard_company_sync_schedule` checking `pg_timezone_names` on every update. Migration `20261211040000_schedule_guard_fast.sql` checks the timezone and daily times only when they change. In a scratch database with 6,700 companies, updating every row's tier took 0.2 seconds.

## Role tagging (13 December 2026)

Each ingested job gets one stored role in `public.job_role_tags` (rules in `server/roles/role-rules.config.ts`, exclude wins). The worker re-tags up to 500 stale jobs per cycle and, when enabled, asks AI about 20 unclear titles. No job rows are deleted or changed. See [ROLE-RULES](ROLE-RULES.md).

## Duplicate jobs are linked at import (15 December 2026)

`jobs.dedupe_key` (company is matched separately) = hash of the cleaned title, cleaned places and the description text with case/spacing folded (`server/jobs/dedupe.ts`). A place without a city also keeps the source's own location text ("US" alone is not enough: many clinic postings share a title and a country). Jobs with no location or no description get no key and are never auto-linked (rule `auto-1.1.0`, tightened after the 15 Dec live dry run, which showed 156 CENTRIA "Behavior Technician" postings keyed "US" only). After each ingestion chunk, `linkExactDuplicates` links a job to the oldest open, unlinked, not-blocked copy of the same company with the same key, unless an admin dismissed that pair. The link uses the existing `duplicate_suppressed` / `canonical_job_id` fields (job hidden from customers, never deleted) and is recorded in `job_duplicate_candidates` (confirmed, rule `auto-1.1.0`) and job history. The sync worker sets it through operation `sync_dedupe`, which `guard_job_write` allows only for false → true. Known gap: when the kept copy closes, the linked copy stays hidden; an admin can reopen the pair. Same company + title in different cities (Relay "Senior AI Engineer (Voyager)" in Toronto and Waterloo) is not merged by this rule. One-time cleanup for existing rows: `npm run review:cleanup` (dry run) and `-- --apply --actor <admin email>`.

Workplace: a remote statement in the title, or "100% remote" / "this role is remote" in the description, now wins over the ATS workplace field (`remoteStatement` in `server/normalization/employment.ts`).
