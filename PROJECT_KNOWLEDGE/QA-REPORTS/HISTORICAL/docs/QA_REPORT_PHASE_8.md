# Historical document: docs/QA_REPORT_PHASE_8.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](QA_REPORT_PHASE_8.md.original.txt).

---

# Phase 8 — Permanent ingestion implementation and QA

30 November 2026 (Asia/Kolkata). Scope: permanent storage, manual reusable ingestion, exact duplicate prevention, conservative duplicate flags, safe updates, read-only job verification, history and real dashboard counts. The repository's React/Vite, Better Auth, PostgreSQL and Cloudflare architecture is retained. No hosted migration/deployment, real source modification, application submission, AI, scheduling or Step 9 management controls were performed.

**Current decision: GO for Step 9 development.** The follow-up implementation fixed QA8-A1/A2/A3 and added permanent ingestion regression coverage. Named department/team hashes preserve relationship meaning; persisted provider watermarks prevent regression when optional payload/timestamps are omitted; empty imports recheck board/company/version and normalization eligibility after I/O. Independent probes confirm all three fixes and 32/32 interim ingestion executions pass. The expanded Step 9 full regression and Worker verification supersede earlier snapshots; see [Phase 9 QA](QA_REPORT_PHASE_9.md). Hosted CPU/memory/database latency remains a release gate. The earlier NO GO audit and blocked runtime results below are retained as historical evidence.

## Implemented requirements

| Area                    | Delivered / verification                                                                                                                                                                                                                                                                                                                                                   |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Foundation check        | Re-ran all 20 Step 7 desktop/mobile normalization cases: 20 passed in 32.7 seconds. Worker baseline remained blocked.                                                                                                                                                                                                                                                      |
| Schema/migrations       | `job_ingestion_v1` adds jobs, locations, departments/teams, salary ranges, private latest payloads, runs/leases and ordered duplicate pairs. Forward/replay migration preserves existing company/admin records. Composite board/company/provider FK, source uniqueness, role/category checks, salary constraints, immutable identity/discovery and RLS/backend privileges. |
| Shared ingestion        | One shared generic source/normalization/storage repository, one configured rule snapshot, one source list fetch, bounded 100-row transactional bulk upserts. Live and normalized-preview entry points share it.                                                                                                                                                            |
| Changes / dates         | Separate canonical source and normalized SHA-256 hashes; independent normalization version; stale update/observation rejection; preserved UUID/first discovery/visibility/publication; monotonic observation; content-change clock only for source business changes.                                                                                                       |
| Optional source data    | Explicit present/removed/unavailable/invalid markers; retained reliable missing/invalid values, atomic reliable removals. Separate location/department/salary hashes avoid unchanged relationship rewrites.                                                                                                                                                                |
| Related/private storage | Multiple locations/departments/teams/ranges per job; fixed-precision salary; one latest accepted private original/metadata/generic input, no duplicate payload history and no raw payload in list or run responses.                                                                                                                                                        |
| Duplicate handling      | Source identity enforced in PostgreSQL. Repeated IDs counted once; same-company different-board candidates bounded to 20/indexed comparisons and flagged only for strong signals. Never merged, removed or hidden.                                                                                                                                                         |
| Concurrency / failure   | Durable board lease and two-import global admission, eight actor/30 global attempts per minute, provider cooldowns, short chunk transactions, reauthorization/eligibility/version checks, constraint/JSON row-failure isolation, abandoned-run recovery, accurate committed counters. Source failures/empty/partial lists preserve existing records.                       |
| Admin                   | Explicit permanent Import Jobs and Import Normalized Jobs actions, busy controls, structured outcomes; read-only global/company job search/filter/pagination, manual history/details, actual stored/active/draft/discovery-day counts. Company filters use a bounded name picker.                                                                                          |
| Regression / security   | Steps 1–7 retained; explicit new-API authorization and field rejection, private actor-bound preview, source SSRF controls, role changes after I/O, visibility/identity constraints, no permanent DELETE privilege and no automatic customer publication.                                                                                                                   |

All valid board import attempts produce a run, including source/version/eligibility/admission failures. Authentication, malformed request bodies, unknown board IDs and unavailable actor-private preview IDs are rejected before a qualified import exists. Structured run failures return a recorded outcome; preflight access/input errors retain normal HTTP errors. Source completeness is tracked independently from storage success. `normalized_records` counts records processed; when a request stops between chunks, `extracted_records - normalized_records` reveals unprocessed source rows. Counts never claim unwritten records were committed.

## Verification results

The clean full regression and focused results are recorded below. Earlier exploratory runs are retained in ignored local evidence and are not counted as clean passes.

| Check                                                   | Result / evidence                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Strict TypeScript                                       | Pass; `.local-checks/step8/typecheck.log`.                                                                                                                                                                                                                                                                                                            |
| Lint / formatting                                       | Pass; `.local-checks/step8/lint.log`.                                                                                                                                                                                                                                                                                                                 |
| Production build + Wrangler dry run                     | Pass; `.local-checks/step8/build-package.log`; Worker bundle 2,915.85 KiB, gzip 588.62 KiB. No deployment.                                                                                                                                                                                                                                            |
| Dependency audit                                        | Pass; zero known vulnerabilities in `.local-checks/step8/audit.json`.                                                                                                                                                                                                                                                                                 |
| Emitted Worker runtime                                  | **Current audit: PASS**, exit 0; `.local-checks/step8/pending-worker.log`. Auth, company/ATS, normalization, empty-board permanent ingestion/history/listing and role revocation pass. The earlier `worker-final.log` failure was historical Application Control blocking, now resolved without policy changes or executable relocation by this task. |
| Full desktop/mobile regressions                         | **146/146 passed**, 73 desktop + 73 Pixel 7, zero failed/skipped/flaky; 306.553 seconds. `.local-checks/step8/regression-clean.json` / `.log`.                                                                                                                                                                                                        |
| Final ingestion/JSON/picker + Steps 4–6 workflow checks | **38/38 passed**, zero failed/skipped/flaky, 44.491 seconds; `.local-checks/step8/focused-final.json` / `.log`.                                                                                                                                                                                                                                       |
| Final hash/selection/timestamp check                    | **28/28 passed**, zero failed/skipped/flaky, 28.556 seconds after the last review refinements; `.local-checks/step8/ingestion-clean.json` / `.log`.                                                                                                                                                                                                   |
| Offline storage benchmark                               | Pass at 100 / 1,000 / 5,000 / 10,000 records for insert, unchanged, update and duplicate flags; 100,000-row query-plan/list checks.                                                                                                                                                                                                                   |
| Limited public API ingestion                            | Pass; one Greenhouse public GET, 23 new jobs; same captured originals reimported as 23 unchanged, zero new.                                                                                                                                                                                                                                           |

New `tests/ingestion.spec.ts` covers canonicalization/presence, insert/repeat/change/stale/normalization-only runs, immutable discovery/visibility and children, backend access/constraints, per-board/global admission and expired leases, row rollback (including malformed JSON), duplicate candidates, API origin/authorization/private previews, source failures/empty/partial results, bounded interactive imports and browser workflow. Existing temporary extraction/normalization tests now assert they add **zero permanent rows**, preserving their original intent. Dashboard tests compare real database-backed formatted counts rather than the earlier unavailable placeholders. The admin session check now targets the authentication status region explicitly, avoiding an unrelated history loader.

Final review refinements: canonical JSON uses code-unit key ordering, avoiding locale/ICU-dependent hashes for Unicode metadata keys; malformed JSON source records are isolated without losing valid neighbors; the name-picker retains its company selection when async options change and has an explicit accessible label; source-updated dates and ingestion timestamps are displayed explicitly. All 28 ingestion executions passed after these refinements, followed by a successful rebuild/package check. Final desktop/mobile screenshots were inspected; the selected company and the scroll-contained table render correctly.

Screenshots of stored jobs at desktop and mobile widths are saved under `test-results/ingestion-administrator-*/step8-jobs-{1440,390}.png`; the workflow also checks page overflow at 1440, 768, 390 and 320 pixels. Existing Step 4–7 tests retain their broader responsive/keyboard/security checks. This is Chromium desktop/Pixel 7 emulation, not an exhaustive physical-device or assistive-technology audit.

## Performance

Reproducible command: `node --expose-gc scripts/verify-ingestion.mjs`. Disposable PostgreSQL 17 on loopback, restricted backend role, Node v24.19.0; no network/AI/source traffic. Rule engine compiled once. The final run overlapped full browser QA/build checks; these single-run wall-clock figures are subject to host load, warm caches and GC. RSS deltas are process deltas across each group, not peak memory or Worker CPU. Insert/update/no-op measurements include normalization, database work, run metadata and candidate checks; standalone normalization is measured separately.

|   Jobs | Normalize ms | Insert ms (queries) | Unchanged ms (queries) | Update ms (queries) | Flag overlaps ms / count | RSS delta MiB |
| -----: | -----------: | ------------------: | ---------------------: | ------------------: | -----------------------: | ------------: |
|    100 |        23.96 |         137.08 (33) |             70.29 (26) |          84.10 (27) |              91.37 / 100 |         33.19 |
|  1,000 |       177.17 |        871.82 (204) |           659.94 (134) |        732.34 (144) |             163.53 / 200 |        100.54 |
|  5,000 |       889.97 |      4,434.82 (964) |         4,386.39 (614) |      9,197.40 (664) |             458.92 / 200 |         81.50 |
| 10,000 |     3,712.65 |   20,364.89 (1,914) |      18,341.11 (1,214) |   19,196.83 (1,314) |             484.05 / 200 |        114.28 |

Query counts include client-issued transaction/lease statements, not SQL executed inside triggers. Duplicate timing imports at most 200 known overlaps onto a second board and includes normalization/storage, rather than timing only a candidate query. Query count grows by chunk, without a per-job lookup loop. An earlier run measured 10,000 inserts in 7,885.79 ms and first-page listing in 153.78 ms; this spread demonstrates why hosted resource measurement remains required.

At 100,000 representative job rows the final full first-page query path (25 DTO rows, counts/summary/history) took **299.97 ms**. `EXPLAIN (ANALYZE, BUFFERS)` selected the source identity unique index (0.048 ms), discovery index with incremental sort (0.386 ms) and company/last-seen index-only scan with incremental sort (0.161 ms). The broad “Engineer” title search selected a sequential scan with LIMIT, stopping after 25 matching rows (0.148 ms); this was not a full 100,000-row scan. GIN title and future description indexes exist; exact totals/aggregate counts still require database counting work. No planner settings were forced to manufacture an index plan. Deep OFFSET pages and broad count/search filters remain growth considerations. Raw plans, timings and client counts are in `.local-checks/step8/benchmarks.json`.

Interactive imports are separately limited to 1,000 extracted records and 100 per transaction; offline 10,000-record success is not an HTTP capacity guarantee. Above that limit the server records a failure before writing jobs. Existing source response limits remain 8 MiB/10,000 rows, and private normalized-preview imports remain a bounded sample.

## Live verification and safe examples

`node scripts/verify-ingestion.mjs --live` at approximately **14:00 IST** on 30 November used one public Greenhouse `greenhouse` board GET through the production extractor: HTTP 200, 23 received/extracted, complete snapshot, 903 ms extraction. In the disposable database the first run completed with 23 new, zero failures/skips (162 ms); repeating the captured in-memory originals completed with zero new and 23 unchanged (92 ms). No second provider fetch, hosted writes, source edits or applications occurred. Production repositories handled the stored rows and safe listing DTO; separate database tests verify private payload cardinality/retention. Evidence: `.local-checks/step8/live.json` and `live.log`.

Safe sample stored DTO (generated IDs abbreviated):

```json
{
  "source_provider": "greenhouse",
  "external_job_id": "8352771",
  "title_normalized": "Recruiting Operations Consultant, Managed Services",
  "job_category_id": "unclassified",
  "source_status": "active",
  "visibility_status": "draft",
  "first_seen_at": "2026-11-30T08:30:55.946Z",
  "source_published_at": "2026-11-17T22:04:17Z",
  "source_updated_at": "2026-11-24T18:13:27Z",
  "locations": [
    {
      "city": null,
      "country": null,
      "original_location": "Anywhere in the United States"
    }
  ]
}
```

The unknown classification/location fields are retained for later review rather than invented. The live sample is a point-in-time QA result; provider availability/counts can change.

## Changed files and architecture references

Created: `supabase/migrations/20261130030000_job_ingestion.sql`; `src/shared/jobs.ts`; `server/jobs/{content,repository,runs,queries,service}.ts`; `src/admin/jobs/{Ingestion,StoredJobs}.tsx`; `tests/ingestion.spec.ts`; `scripts/verify-ingestion.mjs`; root `DATABASE_SCHEMA.md`, `JOB_DATA_SCHEMA.md`, `JOB_INGESTION.md`, `DEDUPLICATION_RULES.md` and this report.

Modified: migration runner, API dispatch/error handling, company/dashboard service/contract, extracted job and normalization input presence/preview contracts, Greenhouse mapper/extraction engine/shared fetch path, temporary normalization cache/version marking, admin route/board/extraction/company/dashboard components, Worker smoke check, prior regression expectations and project/architecture/schema/extraction/tracker/changelog documentation. No dependency was added. Existing project files were already untracked in this workspace; no commit or unrelated cleanup was performed.

See [ER diagram / grants / indexes](../../../HISTORY/root/DATABASE_SCHEMA.md), [fields / dates](../../../HISTORY/root/JOB_DATA_SCHEMA.md), [pipeline / transactions / retention](../../../HISTORY/root/JOB_INGESTION.md), [identity / duplicate rules / hashing](../../../HISTORY/root/DEDUPLICATION_RULES.md) and [canonical task tracker](../../../HISTORY/root/TASKS.md).

## Remaining gates and limitations

1. QA8-A1/A2/A3 are fixed with regression coverage. The emitted Worker smoke test passes; the previous Windows execution block is resolved. Full nonempty import resource headroom under the intended hosted Worker plan remains unmeasured.
2. Measure deployed Worker CPU/memory and database latency for the intended request cap before release. The 1,000-row bound reduces work but is not certified for the Free plan. Larger boards/background ingestion are future work.
3. Apply the migration through the runner and verify restricted hosted DB identity/TLS, callbacks and real mail as separate deployment operations. No hosted data was changed here.
4. Five-minute previews are per-isolate and may miss on another instance; latest payload retention is one row per permanent job, with no unlimited history or automatic deletion. Expired runs recover on a subsequent attempt. Conservative candidate matching has a 20-candidate cap and never performs a merge. English starter normalization dictionaries and uncertain source fields retain Step 7's limits.
5. Step 9 management is now implemented and verified separately in the Phase 9 report. Automatic closure/reconciliation, scheduling and customer search remain deferred.

## Verification of the supplied repeated-import examples

30 November 2026 follow-up: **4/4 additional executions passed** (the two scenarios under desktop and Pixel 7 projects), with zero failed/skipped/flaky cases, in **23.525 seconds**. Strict TypeScript and lint also pass. These are additional targeted checks; the historical clean 146-case full suite was not rerun for test-only additions.

The tests invoke the existing import service with generated Greenhouse response fixtures, exercising the real extractor, one normalization snapshot, restricted PostgreSQL role, chunked upserts, related/private storage and run tracking. They then inspect persisted rows and the protected history/list APIs. The three illustrative days are replayed as successive imports in one disposable test database; no production data, live provider or application code was changed.

| Scenario                    | Incoming | New | Updated | Unchanged | Stored afterward |
| --------------------------- | -------: | --: | ------: | --------: | ---------------: |
| First import                |      100 | 100 |       0 |         0 |              100 |
| Second import               |      110 |  10 |      10 |        90 |              110 |
| Third import                |      115 |   5 |       5 |       105 |              115 |
| 1,000 stored + 500 incoming |      500 | 100 |      40 |       360 |            1,100 |

The first example records **325 received**, **115 distinct stored jobs**, 15 updates and 195 unchanged matches, avoiding **210 redundant insertions**. Its public history contains exactly the three expected runs and agrees with the stored counts.

In the second example, 80% of 500 incoming jobs means **400 existing matches**. The 10% changed-content setting applies to those 400 matches, yielding **40 updated**, **360 unchanged** and **100 new**. Only the 100 new jobs increase storage: **1,000 + 100 = 1,100**. All 600 existing jobs outside the incoming batch retain their source-active status, previous observation and prior run association.

Both scenarios verify unchanged UUIDs, creation/first-discovery timestamps and draft visibility for existing records. The three-import case also checks source publication dates. The second case verifies that exactly the intended 40 existing records have changed source hashes; both cases check one private latest source payload per stored job. Exactly one fixture provider fetch occurs per import (three and two respectively).

No ingestion-code fix was needed. Regression coverage is retained in `tests/ingestion.spec.ts` under the two `provided example:` cases. Reproduce with `npx playwright test tests/ingestion.spec.ts -g 'provided example:' --reporter=json`. Evidence is in `.local-checks/step8/examples.json`, `examples.log`, `examples-typecheck.log` and `examples-lint.log`; Playwright attachments contain the safe run summaries and totals.

## Current pending-work audit — 30 November 2026

The new Step 8 requirements attachment was compared against the actual migration, hashing, merge/upsert, source adapter, run tracking, admin views, tests and earlier evidence. This was a verification request: application code was not changed and no hosted data was accessed or migrated.

Rechecks: strict TypeScript and lint pass; all **32/32 ingestion executions pass** (16 desktop + 16 Pixel 7, 36.121 seconds, zero failed/skipped/flaky), including the supplied repeated-import examples. `npm run test:worker` also passes against the emitted bundle. Logs: `.local-checks/step8/pending-ingestion.json`, `pending-ingestion.log`, `pending-worker.log`. These existing passing tests do not cover the newly discovered cases below.

Three additional probes using a fresh disposable PostgreSQL database and the restricted backend role reproduce open defects:

| ID     | Pending fix                                                    | Reproduction and actual behavior                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Relevant source                                                                               |
| ------ | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| QA8-A1 | Preserve department/team meaning in relationship hashes        | Import department Alpha + team Beta, then swap to department Beta + team Alpha. The job reports one source update, but the relationship hash remains identical and child rows remain Alpha/Beta in their old kinds. `canonical()` sorts the outer array used as a typed tuple, losing the distinction between department and team arrays. Hash named fields (or preserve tuple order), then assert the child rows actually change.                                                                                                                                                                    | `server/jobs/content.ts:101`, `server/jobs/repository.ts:293`                                 |
| QA8-A2 | Preserve the latest source-update watermark for generic inputs | With valid generic records that omit optional `raw_source_data`, accept source update 1 January, then a timestamp-only advance to 1 March, then an incoming record with no update timestamp. The jobs timestamp regresses from March to January because the private accepted input was not refreshed when raw/business hashes stayed equal. Merge against the latest persisted watermark and update timestamp metadata without copying identical payloads. Typical Greenhouse raw payloads include `updated_at`; this probe specifically verifies the reusable provider-independent storage contract. | `server/jobs/repository.ts:389`, `server/jobs/content.ts:65`, `server/jobs/repository.ts:273` |
| QA8-A3 | Recheck eligibility/version after I/O even for empty results   | Disable the board during a provider fetch that returns a valid empty jobs list. The board version advances 1 → 2, but the run still finishes completed with no error. Post-fetch code rechecks authorization only; the per-chunk eligibility/rule checks never run when there are no records. Revalidate current board/company/version (and rule snapshot where applicable) before completing any successful import.                                                                                                                                                                                  | `server/jobs/service.ts:129`, `server/jobs/repository.ts:439`                                 |

Probe evidence: `.local-checks/step8/pending-audit.mjs`, `pending-audit.json`, `pending-audit.log`; all three findings have `confirmed:true`. The reproduction harness is ignored local evidence, not a production module or new infrastructure. Run with `node .local-checks/step8/pending-audit.mjs`; it creates/disposes an independent loopback PostgreSQL cluster on port 55439.

Remaining verification/release work: nonempty import execution and resource measurement under the intended Worker plan, hosted database latency and restricted identity/TLS verification, and applying the migration through the controlled deployment procedure. The existing 1,000-job interactive cap is a documented limit, not proof of Free-plan CPU/memory capacity. There is no need to implement scheduling, job editing/publication, manual job creation, duplicate review/merging, additional extraction providers or customer features to finish Step 8; those remain explicitly outside scope.
