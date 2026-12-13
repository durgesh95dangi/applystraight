# Historical document: docs/QA_REPORT_PHASE_11.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](QA_REPORT_PHASE_11.md.original.txt).

---

# Phase 11 QA — automated synchronization

Implementation verified 1 December 2026; final evidence reconciled 2 December 2026 (Asia/Kolkata). Runtime: Node 24.19, PostgreSQL 17, pg-boss 12.40; existing React/Vite/TypeScript/Better Auth/Cloudflare web Worker retained. This report supersedes the interim `STEP_11_STATUS_AUDIT.md`.

**Decision: GO for Step 12 development. Step 11 implementation and local QA are complete.** The clean full regression passed 198/198 tests with zero skipped/flaky cases; the final targeted synchronization/company/ingestion run passed 50/50. Hosted production deployment/resource/TLS/login checks remain Step 16 release work; no hosting purchase or deployment was performed. No Step 12 implementation was started.

## Completed scope

- Independent Node worker with integrated or separate distributed scheduler, persistent PostgreSQL queue, real heartbeat/health command, bounded global/provider/board concurrency and restart recovery.
- Additive migrations for settings, board schedules, logical runs, workers, observations, per-identity outcomes, system activity and lifecycle fields; explicit restricted SQL worker principal. Existing boards remain disabled for automation and global scheduling starts paused.
- Shared Greenhouse, Lever global/EU and Ashby extraction, immutable normalization and permanent ingestion. Reliable identities are observed independently of mapping; existing hashes, payload privacy, UUIDs, first discovery, source clocks, corrections, effective values and duplicate decisions are preserved.
- Conservative complete-snapshot missing detection, configurable count/time confirmation, administrator-approved anomaly cohorts, safe closure/reopening and eligible-new-job-only publication policy. No source failures or partial pages become an empty successful snapshot.
- Protected global/board controls, pauses, Sync Now, native queue priority, cancellation/retry, server-paginated filters/history/details, company configuration, dashboard statistics, workers and sanitized operational events/retention.
- Worker/deployment/queue/lifecycle/database/publication documentation, canonical task tracker and local startup/health commands.

## Defects resolved

1. Sync Now returned active lease tokens. A common public projection now strips tokens/cohort identities before every enqueue response; reports also strip them.
2. Heartbeat could revive an expired application lease. Renewal requires an unexpired lease and successful native attempt touch; transaction fencing also checks native active state, attempt number, heartbeat and absolute expiry.
3. Displayed priority diverged from pg-boss ordering. Transactional protected priority updates now change both records, including promotion of an existing queued task.
4. Interrupted finalization could leave queue/history out of agreement. Native completion, logical status, ingestion completion and board timing now settle in one transaction; reconciliation replay does not add another missing observation.
5. Invalid content could obscure source observations. Independent trustworthy IDs protect seen records; malformed identities and incomplete responses prevent missing reconciliation.
6. A genuinely separate worker LOGIN lacked the column privilege required for a shared read lock on global settings. The v3 migration grants only the singleton ID privilege, with a regression using a non-owner login.
7. Mobile checkbox controls inherited full-width text-field styling, causing intercepted taps. Explicit checkbox sizing and scrollable tables fix the actual interaction. Stale placeholder/disabled-schedule test assertions were updated to current real state.

## Executed checks

| Command | Outcome |
| --- | --- |
| `npm run test:sync` | Exit 0; **34 named checks**, fresh and repeat migrations, restricted worker LOGIN, all three provider fixture pipelines, repeated imports, timing/approval closure, reopening, empty/invalid/partial snapshots, normalization-version race, manual conflicts, cancellation, priority, token privacy, role denial, overrides, hidden/draft/manual/suppressed preservation, retention and recovery. |
| `node --experimental-strip-types scripts/verify-sync.mjs --live` | Exit 0; four real public connection/extraction paths, queued worker import and captured replay. |
| `node --experimental-strip-types scripts/verify-sync.mjs --benchmark` | Exit 0; 10/100/500/1,000 synthetic boards, zero failed tasks/backlog. |
| `npx playwright test tests/synchronization.spec.ts --project=mobile --reporter=line` | Exit 0; 3/3 mobile API/UI/security workflows after the checkbox fix. Desktop synchronization workflows also passed in the focused run. |
| `npx playwright test --reporter=json` | Final clean run: **198/198 passed**, exit 0, 310.1 seconds, zero failed/skipped/flaky. Initial run had 197 passed and one stale state-dependent dashboard assertion; that assertion is corrected. |
| `npx playwright test tests/synchronization.spec.ts tests/ingestion.spec.ts tests/companies.spec.ts --reporter=json` | **50/50 passed**, exit 0, 98.5 seconds, zero failed/skipped/flaky after final snapshot-status and shared ingestion-history changes. |
| `npm run test:worker` | Exit 0; production-emitted web Worker authentication, provider/global/EU pipeline, ingestion/idempotence, privacy, management, dashboard and Origin/role/cookie smoke checks. |
| `npm run lint` | Exit 0, including TypeScript unused-symbol checks and Prettier. |
| `npm run deploy:check` | Exit 0; TypeScript compilation, production client build and Wrangler dry-run packaging. No deployment. |
| `npm run sync:local:health` | Exit 0; actual local restricted LOGIN reports healthy worker, zero backlog and zero expired attempts. |
| `npm run sync:local -- --once` | Exit 0 on 2 December; real restricted local startup, one paused scheduler cycle and clean worker shutdown. A one-cycle worker intentionally stops rather than remaining healthy. |

Recovery verification kills a separate Node worker process after committed ingestion, advances only disposable lease/native expiry timestamps, runs native supervision and successfully retries under another worker. Controlled interruption checkpoints separately cover committed ingestion and committed reconciliation. Closure tests advance only disposable fixture missing timestamps; no real employer records are manipulated. These tests establish the covered failure paths, not a claim that every possible distributed failure has been simulated.

The complete UI suite uses disposable ports 5174/55434/8026; integration/live/benchmark harnesses use port 55444 sequentially and create fresh clusters. The normal app's accounts and records are separate.

## Actual live provider results

| Provider | Board | Region | First import new | Captured replay unchanged | Replay new |
| --- | --- | --- | ---: | ---: | ---: |
| Greenhouse | greenhouse | global | 21 | 21 | 0 |
| Lever | spotify | global | 103 | 103 | 0 |
| Lever | prima | EU | 88 | 88 | 0 |
| Ashby | linear | global | 30 | 30 | 0 |

**242 unique jobs** stored through the real queue/worker pipeline. All four runs/replays completed successfully. Each board received one actual public connection GET and one actual extraction GET; replay uses the captured response without another public fetch. Counts describe this verification snapshot and may change. No applications were submitted, private employer APIs used or real postings altered. Closures/reopening were verified with fixtures.

Official contracts are the same public APIs reviewed for Step 10: [Greenhouse](https://docs.greenhouse.io/job-board.html), [Lever](https://github.com/lever/postings-api), [Ashby](https://developers.ashbyhq.com/docs/public-job-posting-api). Queue behavior follows [pg-boss](https://pgboss.io/). No universal numeric public-provider quota is assumed; bounded concurrency, conservative intervals and Retry-After handling remain enforced.

## Actual synthetic benchmarks

One local measured run per size, two small valid jobs per board. The same provider limits, native claims, normalization, ingestion, reconciliation, outcomes and logs are used. No third-party network requests. Setup time is included in total duration; scheduler and processing are reported separately. Query counts instrument all in-process owner/web/worker client SQL during scheduling/processing, including queue maintenance; RSS is whole-process sampled memory, not per-task memory or a hosted CPU guarantee.

| Boards | Jobs | Total ms | Scheduler ms | Processing ms | SQL queries | Avg queue wait s | Max task s | Jobs/min | Failures/backlog |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 10 | 20 | 609 | 24 | 501 | 1,262 | 0.279 | 0.140 | 2,397 | 0 / 0 |
| 100 | 200 | 4,643 | 124 | 3,970 | 12,560 | 2.114 | 0.114 | 3,022 | 0 / 0 |
| 500 | 1,000 | 20,480 | 727 | 17,192 | 62,793 | 10.084 | 0.107 | 3,490 | 0 / 0 |
| 1,000 | 2,000 | 36,086 | 1,255 | 31,295 | 125,559 | 17.053 | 0.112 | 3,834 | 0 / 0 |

Sampled peak RSS ranged from approximately 121 to 272 MiB. This small-job workload reveals per-board transaction/query overhead (about 125 queries per board), rather than realistic provider latency or large-description costs. Start with one worker process and at least 512 MiB process memory, then measure the actual host and job distribution; this is an estimate, not provisioning approval. Allow 24 PostgreSQL connections per worker plus web capacity. Global caps remain three tasks/two per provider across processes. Extraction retains existing bounded responses/pages/records and the 60-second total retrieval deadline. Further throughput optimization should be driven by hosted measurements.

## Operations and local activation

The normal local database received all three additive migrations. Before/after counts matched: **2 users, 1 company, 1 board, 0 jobs**. Its existing verified administrator was preserved. The normal development server was restarted with a clean PostgreSQL shutdown and the same persistent data directory; the independent local worker uses a private separate LOGIN. No credentials are stored in tracked source or this report.

App: `http://127.0.0.1:5173/admin/sync`. Background worker and web server are running. Global automation remains paused and existing board sync remains disabled. Explicit Sync Now is available for an active connected board. Use `npm run sync:local` / `npm run sync:local:health` locally; production uses private `SYNC_DATABASE_URL` with `npm run sync:worker` / `npm run sync:health`. See the operational documents for grace periods, pooling and restart behavior.

## Evidence and remaining release gates

Evidence: `.local-checks/step11/controlled.json`, `controlled-final.log`, `live.json`, `benchmark.json`, `regression.json` (initial), `regression-final.json`, `affected-final.json`, `mobile-final.log`, `web-worker-final.log`, `lint-final.log`, `build-deploy-final.log` and local worker logs. Artifacts are intentionally ignored by Git and contain no worker passwords.

Hosted login provisioning, TLS, actual hosting memory/CPU/connection budgets, service restart configuration, real deployed mail and production deployment remain environment-specific release gates. No paid infrastructure, new provider, customer-facing feature, bulk company import, AI or permanent job deletion was introduced. The pre-completion diagnostic script retains the historical reproductions; final permanent regressions assert the fixes.
