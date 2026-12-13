# Historical document: docs/QA_REPORT_PHASE_10.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](QA_REPORT_PHASE_10.md.original.txt).

---

# Step 10 — Lever and Ashby extraction QA

1 December 2026, Asia/Kolkata. Scope: public Lever global/EU and Ashby extraction through the existing shared normalization, permanent storage and administrator management architecture. Existing React/Vite, PostgreSQL, Better Auth and Cloudflare Worker are retained. No hosted migration/deployment, private employer API, application submission, website scraping, scheduling, automatic closure/reconciliation, customer feature, AI or MFA was introduced.

**Decision: GO for Step 11 development.** All required live boards, local functional/security/regression/runtime checks and configured synthetic benchmarks pass. Full regression: **192/192** in **295.5 seconds**. Final ingestion/provider suite: **54/54** in **48 seconds**. Final provider checks after the asynchronous board-selector fix: **20/20** in **22.4 seconds**. All three runs have zero failed, skipped or flaky outcomes. Production release remains subject to hosted identity/TLS/migration and intended-plan resource validation. Step 11 was not started.

## Completed tasks and architecture

- Verified retained Steps 8/9 contracts and preceding Phase 9 evidence (172 full regressions, 54 affected checks and populated upgrade/replay). Current full regression reruns existing functionality with the new adapters.
- Added Lever global/EU and Ashby mapping behind one shared adapter registry/runner. Region-specific endpoints never fall back to another region. Lever uses documented skip/limit pagination; Ashby uses includeCompensation=true and listed eligibility. No provider-specific normalizer, storage service or jobs table was added.
- Preserved source identity, complete meaningful description sections, primary/secondary locations, structured addresses, team/department, employment/workplace and independent base compensation. Full original objects, markup, undocumented fields and non-base compensation stay private. Source dates are not inferred from extraction, UUIDs or undocumented fields.
- Lever description assembly uses combined description or opening/body, lists/headings, additional content and compensation descriptions, once per HTML/plain alternative. Mapped markup is sanitized through the existing pipeline while full originals remain private. Ashby stable identity validates official board/posting UUID paths and matching supplied IDs; tracking does not change identity.
- Added provider capability metadata, shared preview fields, exclusion/eligible counters and real integration-board stored-job/latest-import facts, links and refresh after imports. Corrected the asynchronous board selector so displayed selection and applied URL filters agree.
- Reused immutable normalization snapshots, atomic upserts, field-presence merging, private payload storage, first-discovery preservation, effective resolver, corrections/conflicts, platform visibility and reversible duplicate suppression. Stored re-normalization remains provider-independent with no source fetch or observation-clock change.
- Bounded requests, responses, pagination, retries and records; retained earlier valid pages on later failures; reconciled explicit exclusions separately from validation/storage skips. Empty is successful; failure never becomes empty success. No missing/excluded/partial job is closed or deleted automatically.

Official references and supported usage: [Lever Postings API](https://github.com/lever/postings-api), [Lever public/private API distinction](https://hire.lever.co/developer/support), [Ashby Job Postings API](https://developers.ashbyhq.com/docs/public-job-posting-api), [Greenhouse Job Board API](https://docs.greenhouse.io/job-board.html). Firecrawl returned HTTP 402, so the official sources were reviewed directly. The implementation uses public GETs, no credentials/application requests, its own bounded rate handling and Retry-After; no universal numeric public-GET quota is invented. [Lever customer terms](https://www.lever.co/legal/terms-of-service) and [Ashby customer terms](https://www.ashbyhq.com/resources/terms) were reviewed alongside those API docs. No customer agreement was accepted or private employer account accessed, and no blanket redistribution permission is inferred from these terms.

## Actual live verification

Command: node --experimental-strip-types scripts/verify-providers.mjs --live. Exit 0. Disposable PostgreSQL on loopback port 55443, restricted runtime role; no hosted/user records changed. Each board received one real connection GET and one real extraction GET. Replay imported the captured complete response again without another public fetch. Source counts can change after this dated verification.

| Provider   | Board      | Region | Unique stored | First new | Replay unchanged | Multi-location jobs | Jobs with base salary |
| ---------- | ---------- | ------ | ------------: | --------: | ---------------: | ------------------: | --------------------: |
| lever      | spotify    | global |           102 |       102 |              102 |                  42 |                     1 |
| lever      | prima      | eu     |            90 |        90 |               90 |                   4 |                    74 |
| ashby      | linear     | global |            30 |        30 |               30 |                   7 |                    10 |
| ashby      | ashby      | global |            77 |        77 |               77 |                  66 |                    77 |
| greenhouse | greenhouse | global |            21 |        21 |               21 |                   0 |                     0 |

All five connection tests and extractions succeed with complete snapshots. **320** eligible postings were stored; replay created **zero** new jobs and kept **320** unchanged. Every actual extracted job was stored without validation skips/failures. Both Lever regions were verified live. No unlisted row appeared in these captured boards; explicit exclusion, malformed eligibility and counter reconciliation are independently covered by controlled fixtures. Live source identity, description, application links, geography, normalized fields, available salary, private payload retention and repeat uniqueness were exercised by the real pipeline.

Palantir was initially probed but its unpaginated connection response exceeded the existing 5 MiB connection limit. That limit was preserved, and Spotify provided the required verified global board. Initial Ashby ingestion identified three records whose duplicated markup exceeded the 1 MiB storage-input limit. Sanitizing the mapped copy while retaining complete private originals resolved all three; the final run stores all 77 Ashby records without relaxing limits. A generated large-markup/XSS regression verifies this behavior.

Evidence: .local-checks/step10/live.json and live-final.log. Sample records in the JSON report include bounded description excerpts; actual private storage retains full originals. Example (description bodies omitted here):

```json
{
  "extracted": {
    "provider": "ashby",
    "external_job_id": "12f8f208-0b9c-4569-bb3d-41c8a197029e",
    "title": "Senior / Staff Product Engineer",
    "locations_raw": ["North America"],
    "source_published_at": "2026-03-04T02:08:44.483Z",
    "source_updated_at": null
  },
  "normalized": {
    "external_job_id": "12f8f208-0b9c-4569-bb3d-41c8a197029e",
    "title_normalized": "Senior / Staff Product Engineer",
    "normalized_role": null,
    "locations": [
      {
        "original_location": "North America",
        "city": null,
        "state_or_region": "North America",
        "country": null,
        "country_code": null,
        "location_type": "region",
        "normalization_status": "normalized"
      }
    ],
    "employment_type": "full_time",
    "workplace_type": "remote",
    "salary_ranges": [
      {
        "min": 240000,
        "max": 320000,
        "currency": "USD",
        "period": "annual",
        "location": "US Remote"
      }
    ],
    "normalization_version": "1.0.0:1"
  },
  "ingestion": {
    "new_jobs": 30,
    "updated_jobs": 0,
    "unchanged_jobs": 0,
    "status": "completed",
    "snapshot_complete": true
  },
  "repeat": {
    "new_jobs": 0,
    "updated_jobs": 0,
    "unchanged_jobs": 30,
    "status": "completed"
  }
}
```

## Automated verification and commands

| Command / check                                                       | Final outcome                                                                                                                                                                                                              | Evidence                                   |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| npx playwright test --reporter=line,json                              | 192/192, exit 0; zero failed/skipped/flaky                                                                                                                                                                                 | regression.json / regression.log           |
| Provider + ingestion suites                                           | 54/54, exit 0; zero failed/skipped/flaky                                                                                                                                                                                   | final-affected-clean.json / .log           |
| Final provider suite                                                  | 20/20, exit 0; verifies linked board selection and Apply filters                                                                                                                                                           | provider-final.json / .log                 |
| npm run lint                                                          | Exit 0; TypeScript unused-symbol checks and Prettier pass                                                                                                                                                                  | lint-final.log                             |
| npm run test:worker                                                   | Exit 0; emitted Worker covers Greenhouse, Lever global/EU and Ashby extraction/normalization/import/replay/exclusions, existing auth/roles/company/manual jobs/corrections/publication/dashboard/Origin/cookies/revocation | worker-final.log                           |
| npm run deploy:check                                                  | Exit 0; TypeScript production build and Wrangler dry-run package; no deployment                                                                                                                                            | deploy-check-final.log                     |
| node --experimental-strip-types scripts/verify-management-upgrade.mjs | Exit 0; populated Step 8 source jobs upgrade/replay with all current migrations; identities/clocks/private payloads/publication remain                                                                                     | upgrade.log and prior harness upgrade.json |
| Synthetic provider harness                                            | Exit 0; all eight provider/size datasets and replays pass                                                                                                                                                                  | benchmarks.json / benchmarks-final.log     |

The 20 provider executions cover global/EU routing, documentation-based fields, full descriptions without HTML/plain duplication, structured addresses, tiers/base-only compensation, unknown timestamps/remote scope, strict official Ashby identities/tracking, listed exclusions, malformed envelopes/records, empty/failed/oversized/redirected responses, required pagination/repetitions/partial failures, cross-provider identities/duplicate suppression on re-import, current authorization/Origin/endpoint allowlists, safe markup/private data, source updates/correction conflicts, publication/observation/discovery preservation, stored re-normalization and browser workflows. The full suite retains 172 foundation/auth/company/ATS/extraction/normalization/ingestion/management checks. Existing concurrency, cooldown, stale versions, database constraints, partial commits and eligibility rechecks remain covered.

Browser workflows for both new providers exercise configure/test → fetch → normalize → import → repeated import → integration counts → stored board-filtered jobs. Tests assert no page overflow at 390/1440. Existing six-width foundation/company/ATS checks pass. The 390-pixel Ashby Jobs screenshot was visually inspected; actions/filters/text remain within the viewport and wide tables scroll inside their region. Screenshot evidence is under test-results/providers-*.

Interim failures and diagnostic logs are retained in ignored local evidence: stale integration counts were fixed; a later overbroad script-string assertion matched the word description and was narrowed to executable markup/marker. The final clean results above supersede those interim outcomes.

## Actual synthetic benchmarks

Command: node --experimental-strip-types scripts/verify-providers.mjs, exit 0. Node v24.19.0, local PostgreSQL 17, one measured run per provider/size. Both providers use the restricted runtime, one normalization snapshot and existing bounded storage chunks. Each dataset is fully inserted and replayed unchanged: **13,200** unique source jobs across all datasets, zero redundant inserts on replay.

Validation is envelope validation; per-record validation is included in mapping. Retrieval includes decoding/JSON parsing. Pipeline time is extraction total + measured normalization + first ingestion. Replay is measured separately. Each extraction-call count below excludes one additional connection check. Harness total, response bytes and sample records are retained in benchmarks.json. RSS is process delta, can be negative after GC, and is not peak/Worker/database memory or a production SLA. The 5k case uses an explicit 16 MiB offline response profile/internal repository; production extraction defaults to 8 MiB per response/32 MiB successful bodies and interactive imports remain capped at 1k.

| Provider |  Jobs | Extraction calls | Retrieval ms | Envelope validation ms | Mapping ms | Normalization ms | First ingestion ms | Replay ms | Pipeline ms | RSS delta MiB |
| -------- | ----: | ---------------: | -----------: | ---------------------: | ---------: | ---------------: | -----------------: | --------: | ----------: | ------------: |
| lever    |   100 |                1 |          0.9 |                      0 |       11.9 |               23 |              169.1 |     113.6 |         205 |          40.5 |
| lever    |   500 |                3 |          3.6 |                      0 |       44.3 |             89.5 |              708.2 |     543.9 |       845.7 |         146.7 |
| lever    | 1,000 |                5 |          6.3 |                      0 |       41.1 |            117.4 |             1344.4 |    1088.4 |      1509.8 |            27 |
| lever    | 5,000 |               21 |         29.4 |                      0 |      258.1 |            581.3 |             7618.5 |    7108.9 |      8488.9 |         128.4 |
| ashby    |   100 |                1 |          0.8 |                    0.1 |        4.2 |              8.3 |              161.1 |     119.6 |       174.4 |          -0.8 |
| ashby    |   500 |                1 |          4.8 |                      0 |       15.6 |             43.7 |              720.7 |     547.7 |       784.4 |          14.3 |
| ashby    | 1,000 |                1 |          8.5 |                      0 |       29.3 |             91.8 |               1750 |    1227.4 |      1879.8 |          -4.2 |
| ashby    | 5,000 |                1 |         36.2 |                      0 |      192.8 |            496.3 |             8232.6 |    7080.4 |      8957.9 |          -5.5 |

Lever exact 250-row multiples require a terminal empty request, hence 500→3, 1k→5 and 5k→21 requests. Ashby uses one board response. No per-job API requests or separate storage pipelines are introduced. Local measurements do not certify CPU/memory headroom under a hosted Worker plan.

## Files and migration

The final provider suite also verifies Greenhouse, Lever, Ashby and manual jobs under one company: provider filters return each source, combined role/category/country/employment/workplace filters return all four, and company counts remain accurate. Cross-provider suppression survives secondary re-import without deleting any of the four records. The local development harness now handles idle database disconnects with a sanitized message instead of dumping a connection object during test teardown; active request errors still follow the existing safe API handling.

- Added server/ats/extraction/lever.ts, ashby.ts and mapping.ts; extended engine.ts/types.ts/preview.ts and shared ATS/extraction/normalization contracts. HTTP decoding exposes successful response byte counts for measurement.
- Shared normalization locations/engine accept structured provider addresses, and source content hashing includes them. Ingestion/runs/shared job DTOs track exclusions and preserve unknown eligible counts; partial source failures retain durable reasons.
- Added supabase/migrations/20261201010000_ats_provider_extraction.sql, recorded as ats_provider_extraction_v1 by the serialized migration runner. Only job_ingestion_runs.excluded_records is new, nonnegative/default 0; no jobs table, identity constraint or permission replacement.
- ATS repository/UI show real per-board storage/import state and supported provider actions; extraction detail previews expose approved location/team/employment/workplace/salary fields. Import completion refreshes facts. JobList's asynchronous board selector preserves linked selection.
- Added tests/fixtures/providers.ts, tests/providers.spec.ts and scripts/verify-providers.mjs; extended isolated dev/Worker fixtures, Worker smoke and the previous unimplemented-Lever assertion to reflect verified extraction eligibility.
- Documentation: ATS_INTEGRATIONS.md, ATS_PROVIDER_MAPPING.md, JOB_DATA_SCHEMA.md, JOB_INGESTION.md, NORMALIZATION_RULES.md and its canonical docs file, DATABASE_SCHEMA.md, PROJECT_PLAN.md, TASK_TRACKER.md/TASKS.md, CHANGELOG.md, README.md and ARCHITECTURE.md.

## Limits and remaining release work

1. Deploy neither code nor migrations without the normal hosted release procedure. Restricted hosted identity/TLS, actual callbacks/mail and deployed resource/database latency remain unverified here; local QA changed no hosted data.
2. Retain 1k interactive imports, existing 5 MiB connection checks, default 8 MiB extraction response/32 MiB successful-body limits, 60-second request-stage budget, max-50 requests/max-41 pages/max-10k jobs. Large boards can be rejected/incomplete under configured limits; no completeness is fabricated at a cap.
3. Provider undocumented fields/format changes, missing source modification dates, Ashby's last-published semantics, optional compensation/currency/interval/geography limits and conservative duplicate matching remain explicit. Source flags do not establish worldwide remote eligibility, and equity/bonus is not base salary.
4. Existing per-isolate five-minute previews, latest-one private payload retention, maximum candidate/group/bulk bounds and starter dictionaries remain. No automatic closure, synchronization, background infrastructure or customer endpoints were started.

There is **no critical Step 10 defect or blocked required verification** in the final checks. **GO for Step 11 development**, with production release gates kept separate.
