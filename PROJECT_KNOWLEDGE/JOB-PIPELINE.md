# Job pipeline: identity-based newness, listing index, adaptive schedules

Decided by Durga on 11 December 2026. Rationale and competitor research: [recommendation doc](https://claude.ai/artifact/DQNP6wHchRjVHcdTshKjWQ).

## Jobs are deleted 30 days after posting (30 December 2026)

Durga: "just follow simple rule if a job is 30 days old delete it", with no check whether it is still open. This replaces the 11 December rule that jobs are never deleted.

- `directapply_auth.prune_old_jobs(days, batch)` (migration `20261230060000_retention_cleanup.sql`, setting `job_keep_days`, 30, minimum 7) deletes jobs posted more than 30 days ago, open or closed, with their history, reports and apply clicks. A job without a posting date counts from the day it was found. The daily worker deletes up to 200 a minute and writes a `jobs.old_deleted` sync event.
- It waits while the job's board is being read, and while a younger job points to it as its original (`canonical_job_id`).
- `public.job_listings` is kept, and an id known for more than 7 days is never new again (`newJobWindow`), so a deleted job does not come back while the company still lists it.
- No list is read again to see whether a job is open. A list that is read whole anyway (Greenhouse, Ashby, Teamtailor, Lever, Workable and other one-request lists) still closes its missing jobs at no cost. On SmartRecruiters over 100 jobs, Workday, SuccessFactors and custom boards a filled job stays visible until day 30.
- A deleted job's page is unknown to the site, so the closed page and the later 410 in `server/customer/seo.ts` apply only until then. Totals of "every job found" count stored jobs, so they fall too.

## New jobs clear review in minutes (31 December 2026)

Durga: "If we get a job, it should not go under review. If it goes, it should get clear within the next 5 minutes." On 31 Dec, of 4,900 jobs found in 24 hours still in review: about 900 had a title-rule role that the publish step ignored, about 3,000 waited on or were refused by the AI role check, and about 1,000 had no description or apply link. Fixes, keeping the local Ollama model (Durga: "Don't change the AI"):

1. **Title-rule role counts.** `refreshEffectiveJobs` uses a `job_role_tags` role with `match_source` rule or ai (enabled role in an enabled category) when Job Intelligence has no primary mapping. `refreshRoleGaps` (AI loop, every pass) refreshes open drafts whose tag has a role but whose effective values do not, and scans their companies soon so they publish.
2. **AI about twice as fast and less strict.** Writing a definition for each suggested role took about half the AI's time; outside the quiet hours a suggestion is saved with `PENDING_DEFINITION` and `defineSuggestions` writes it in the quiet hours. A title with a tech word is asked yes/no against its closest role at 0.10 lower closeness (0.45 instead of 0.55); the yes/no answer still decides. The loop checks again every 30 s when idle (was 60 s).
3. **Descriptions and apply links from 10 career sites.** JSON API boards can have a per-job `detail` request and relative links are made absolute ([Extraction methods](EXTRACTION-METHODS.md)). `scripts/fix-board-details.ts` sets it for Qualcomm, Ford, Lockheed Martin, Northrop Grumman, Ericsson, Netflix and HSBC, maps the list description for UST and EPAM, and turns on job pages for Tata Elxsi. Stored jobs without a description are read again at their board's next scan.

## Fields we keep (29 December 2026)

Fetched and saved: title, description, locations, workplace, employment type, seniority, departments, salary, job link, apply link, posted and updated dates, requisition id, and what the role and location rules derive.

- **Not collected any more:** team, second (internal) job id, contract type, working hours. Their columns remain and are written as null or `unknown` (`removedColumns` in `server/jobs/repository.ts`); `job_departments` gets no `team` rows.
- **Provider record:** read in memory during a fetch, not stored. `raw_source_data` holds only the last day to apply (`storedSourceData` in `server/jobs/content.ts`), or null.
- **Hashes:** the removed fields stay in the hashes as fixed empty values. When a stored hash still counted one, `unchangedSourceHash` compares the saved input and keeps the old hash, so the job is not reported as updated.
- **Older rows:** `scripts/trim-job-source-data.mjs`, after the release that stops saving these fields. It frees space inside the table; `vacuum (full, analyze) directapply_auth.job_source_payloads` returns it to the disk, locks the table while it runs and needs room for a second copy.
- **Per-scan id log:** `public.sync_observations` is no longer written. `public.job_listings.last_seen_at` records when an id was last seen. Older rows still age out in worker maintenance.

## Smart scan: read only what is new (30 December 2026)

Durga: "scrape less and still get last 24 hour posted jobs". Code: `server/sync/scan-plan.ts` (the plan), `server/ats/extraction/engine.ts` (carries it out), `server/sync/worker.ts` (stores the result). Applies to scheduled scans; Sync Now always reads everything.

| Provider | A scheduled scan |
|---|---|
| Greenhouse, Ashby, Teamtailor | Sends the ETag of the last clean read. "304 Not Modified" = nothing changed: one empty answer, and every open job counts as seen |
| SmartRecruiters, over 100 open listings | `releasedAfter` = last scan minus 48 hours. Smaller boards: the whole list is one request anyway |
| Workday, SuccessFactors, JSON API, HTML page | Stops at the first page with only known or old jobs. The engine checks the order as it reads (40+ jobs, 80% dated, at most 10% out of order); a list that isn't newest first (Wipro, HCLTech) is read to the end |
| Lever, Workable, Recruitee, Gem, BambooHR, Rippling, Oracle | No usable header or filter (tested on live boards). The whole list, and only new ids are opened |

- **Job pages:** only for an unseen id that matches a role and is recent enough (`needsDetail` in `import-lookup.ts`), or a stored job still without a description. Before this, matching jobs that were too old to be added were opened again on every scan, which was most of the SmartRecruiters traffic. BambooHR opened every job on every scan.
- **No repeated full list.** A board is read whole once; after that the date filter and early stop never look for closed jobs. Every job goes at 30 days (above).
- **State:** `public.board_list_state` keeps `full_read_at`, the ETag (only after a clean, fully stored read) and `state_key` (extraction revision, board, normalization, role settings and tech titles). When the key differs, the list is read again. Raise `EXTRACTION_REVISION` when a mapping changes.
- **304 and closing:** a job missing at the last read is still missing, so a 304 counts as its next confirmation.
- **Not noticed until something else changes:** an edited description on a SmartRecruiters or BambooHR job already stored.
- **Watch it:** `sync_events` rows `extraction.planned` with `mode`, `unchanged`, `newest_only` and `requests`.
- **Skipped for its place:** a job read once and not stored because it is outside the US and India is marked in `public.job_listings.place_skipped` (migration `20261230080000_place_skipped.sql`), so its page is not opened again.
- Tests: `npm run test:smart-scan`.

## Only US, India and remote jobs are stored (30 December 2026)

Durga: "only store jobs which are remote us or india based ... i dont want to scrape jobs from other country which is in office or hybrid". `server/jobs/place-filter.ts` runs on each new job after its locations are normalized (`server/jobs/repository.ts`). It is kept when it is remote (workplace remote, a remote location, or remote-eligible in the US or India), or when any place is in the US or India, whatever its workplace. It is also kept when no place has a known country, so a job whose location cannot be read is not lost. Otherwise (every known country elsewhere, on-site, hybrid or not stated) it is not stored and counts as an excluded record. Jobs already stored are not touched. Measured on jobs first seen 23 to 30 Dec 2026: 7,872 new jobs, 2,702 would have been skipped (1,092 with a tech role; mostly GB, FR, CA, DE, CN), 1,205 kept with no readable country. Tests: `server/jobs/place-filter.test.ts`; the sync checks use New York postings (`usAshbyPosting`, `usLeverPosting` in `tests/fixtures/providers.ts`).

## New = unseen job ID

`server/jobs/admission.ts`: an ID not stored for the board is new. The posting date only filters stale listings via `newJobWindow(value, now, options)` (rolling, no 09:00 calendar day):

- `NEW_JOB_MAX_AGE_DAYS = 2` normally (30 until 30 December 2026; a strict 24 hours would have missed 6% of 4,647 jobs, two days 3%). It grows to the time since the last good scan plus a day, 30 at most, so jobs posted while a board was failing are not lost. A date without a time counts to the end of its day. A job is judged on the day the index first saw it, for 7 days, so one whose page failed or whose title was marked tech later still gets in.
- `BASELINE_MAX_AGE_DAYS = 7` on a board's first sync and, forever, for any listing first recorded on a baseline run (`job_listings.is_baseline`), so a newly added company's back catalogue never appears as new.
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
- Extra requirements become SQL in `server/jobs/publication-rules.ts` `publicationRequirementSql()`. Location = workplace type remote or at least one normalized location. (Changed 29 December 2026: remote, or any location with a country; see below.)
- `server/sync/worker.ts` reconcile now publishes every draft on the run's board that was never published and never admin-edited and meets the rule, not only jobs created by that run. The migration relaxes `guard_job_write` to match (`old.board_id` = the run's board and `old.published_at is null`).
- Admin: Synchronization → Overview → Auto-publish card (`src/admin/AutoPublishSettings.tsx`) with the switch, checkboxes and counts of drafts missing each field. API `GET/PATCH /api/admin/sync/publication`. Boards with `sync_board_settings.publication_policy='draft'` stay manual.
- Held jobs keep the existing review warnings ("No classified role", "Location is missing or ambiguous").

Verification: migrations applied to fresh PostgreSQL 16; requirement and held-count SQL ran as the worker and server roles; `scripts/verify-sync.mjs` passed 36/36 and exited 0. UI not run in a browser.

## Location rule: remote, or a known country (29 December 2026)

Local only: not committed, not deployed. Durga: "if we get country or remote then publish it; if job is remote then don't check country or city", then "remove city strict rule".

- The location requirement passes when the job is remote (workplace type, or a location such as "Remote", "Anywhere", "Work from home", "Worldwide") or any one location has a country. A city is never required; the city list (`city_alias` rules) only helps find the country of a lone city name such as "Berlin".
- SQL: `publicationRequirementSql()` and `heldDraftCountsSql()` in `server/jobs/publication-rules.ts`, the `missing=location` filter in `server/jobs/management-queries.ts`, and `ambiguous_locations` in `server/monitoring/repository.ts` all check `location_type='remote'` or a `country_code`. The "Location is missing or ambiguous" review issue uses the same test (`server/jobs/effective.ts`).
- Reading a place (`server/normalization/locations.ts`):
  - A known country in the last part keeps the city as written ("Austin, Texas, United States", "London, UK"), unless the city list puts that city in another country ("Bangalore, US" keeps only the country).
  - US states and Canadian provinces by code or name give the country: "Rollins Fork, VA" (Virginia, not the Vatican), "New York, NY 10001", "Boston, MA", "Toronto, ON". "Georgia" after a city is the US state.
  - DE, IN and ID after a city are as often Germany, India and Indonesia: they count only with a ZIP code ("Indianapolis, IN 46204") or the city list.
  - Other forms: "Munich (Germany)", "India - Pune", "San Francisco, CA • New York, NY • United States", native names (Deutschland, Nederland, España, México…), extra fields after "|", and a work style at the end ("Denver, CO - Hybrid", "Madrid Office").
  - Still held: a lone city the list doesn't know ("Austin", "Dublin"), "London" and "Paris" alone (ambiguous on purpose), and text with no place.
- Stored jobs: `node scripts/renormalize-locations.mjs --local` (dry run), then `--apply --actor <admin email>`. It re-reads the locations of open jobs never edited by an admin from their stored source input, rewrites only jobs whose locations change, and refreshes every open job's customer view and review issues. It never publishes; each company's next sync run publishes drafts that now pass (auto-publish).
- Review count: jobs of inactive companies are no longer counted or listed as needing review (`needsReview` in `server/jobs/management-queries.ts`, the quality export in `server/admin/repository.ts`, `needs_review` in `server/monitoring/repository.ts`). Their data and flags are unchanged.
- Tests: `tests/location-rule.spec.ts`; `tests/normalization.spec.ts` now expects "Boston, MA" to be Massachusetts, US.

## Schedule guard speed fix (11 December 2026)

On Durga's database, the first tier refresh touched ~6,700 schedules and kept the worker busy for about 5 minutes. The cause was `guard_company_sync_schedule` checking `pg_timezone_names` on every update. Migration `20261211040000_schedule_guard_fast.sql` checks the timezone and daily times only when they change. In a scratch database with 6,700 companies, updating every row's tier took 0.2 seconds.

## Role tagging (13 December 2026)

Each ingested job gets one stored role in `public.job_role_tags` (rules in `server/roles/role-rules.config.ts`, exclude wins). The worker re-tags up to 500 stale jobs per cycle and, when enabled, asks AI about 20 unclear titles. No job rows are deleted or changed. See [ROLE-RULES](ROLE-RULES.md).

## Duplicate jobs are linked at import (15 December 2026)

`jobs.dedupe_key` (company is matched separately) = hash of the cleaned title, cleaned places and the description text with case/spacing folded (`server/jobs/dedupe.ts`). A place without a city also keeps the source's own location text ("US" alone is not enough: many clinic postings share a title and a country). Jobs with no location or no description get no key and are never auto-linked (rule `auto-1.1.0`, tightened after the 15 Dec live dry run, which showed 156 CENTRIA "Behavior Technician" postings keyed "US" only). After each ingestion chunk, `linkExactDuplicates` links a job to the oldest open, unlinked, not-blocked copy of the same company with the same key, unless an admin dismissed that pair. The link uses the existing `duplicate_suppressed` / `canonical_job_id` fields (job hidden from customers, never deleted) and is recorded in `job_duplicate_candidates` (confirmed, rule `auto-1.1.0`) and job history. The sync worker sets it through operation `sync_dedupe`, which `guard_job_write` allows only for false → true. Known gap: when the kept copy closes, the linked copy stays hidden; an admin can reopen the pair. Same company + title in different cities (Relay "Senior AI Engineer (Voyager)" in Toronto and Waterloo) is not merged by this rule. One-time cleanup for existing rows: `npm run review:cleanup` (dry run) and `-- --apply --actor <admin email>`.

Workplace: a remote statement in the title, or "100% remote" / "this role is remote" in the description, now wins over the ATS workplace field (`remoteStatement` in `server/normalization/employment.ts`).
