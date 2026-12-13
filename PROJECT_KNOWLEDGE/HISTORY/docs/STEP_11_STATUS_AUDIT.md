# Historical document: docs/STEP_11_STATUS_AUDIT.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](STEP_11_STATUS_AUDIT.md.original.txt).

---

# Step 11 status audit

Audited 1 December 2026 (Asia/Kolkata) against the supplied Step 11 specification. This is an interim status assessment, not final Step 11 QA approval. Steps 1–10 were not re-certified in full during this audit.

**Historical interim audit.** The user subsequently requested completion. The fixes and current verification are recorded in [Phase 11 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_11.md); the findings below describe the pre-completion snapshot and are retained as evidence.

## Implementation already present

| Area | Current evidence |
| --- | --- |
| Database foundation | Additive synchronization migration, pg-boss queue schema, global and per-board settings, logical runs, workers, observations, outcome records, indexes and lifecycle fields exist. Fresh migration and repeat migration pass in the disposable harness. |
| Independent process | `scripts/sync-worker.mjs` and the `sync:worker` / `sync:scheduler` commands exist. They use a separate SQL worker role and do not require an admin browser session. |
| Scheduler and queue | Due-board selection, six-hour defaults, jitter, persistent dispatch, priorities, duplicate-board prevention, global pause and scheduled eligibility checks are implemented. Two-scheduler and two-worker basic coordination checks pass. |
| Shared provider pipeline | Greenhouse, Lever and Ashby use the existing adapters, normalization, permanent ingestion and effective-data services. All three provider paths pass controlled fixtures. |
| Job updates | Initial insertion, repeated-import deduplication, changed-content updates and unchanged records pass controlled checks. |
| Lifecycle | Reliable identities are collected separately from successful mapping. Missing counters, complete-snapshot gating, time/count thresholds, anomaly cohort approval, closure and reopening are implemented. Controlled confirmation, reopening, empty-response and provider-failure checks pass. |
| Administrator controls | `/admin/sync`, basic overview/queue/history/running/failed/worker/settings views, per-board scheduling, Sync Now, cancellation, retry, anomaly review and dashboard integration exist. These are not yet fully verified or feature complete. |
| Worker protection | Attempt tokens, transactional fencing, heartbeat records and basic role separation exist. An invalid token is rejected and the web SQL role cannot read native queue tables. Lease recovery still has the defect below. |

## Confirmed defects

1. **Active lease token returned to the browser.** Sync Now returns the complete row from `enqueue()`. If a task is running, this includes its `lease_token`. The reporting endpoints strip this token, but the enqueue response does not. Confirmed through the actual synchronization service using a disposable database; the probe records only a boolean, never the token value.
2. **Expired application lease can be revived.** Worker heartbeat extends the lease without requiring the old lease to remain unexpired or checking the result of native queue ownership renewal. The probe expired a running attempt and confirmed that heartbeat made its application lease valid again. Recovery must invalidate old ownership and prevent stale work from regaining permission to commit.
3. **Queue priority and displayed priority diverge.** Promoting an existing scheduled task through Sync Now sets application priority to 100, while its already-enqueued pg-boss job retains priority 0. The queue must receive the priority change or the interface must accurately describe the behavior.

The implementation was not modified to fix these defects during this status audit.

## Remaining implementation

- Complete board pause/resume and richer board status information in the company ATS workflow.
- Complete queue/history filters for company, date, priority and snapshot completeness; provide the requested task timing and failure/warning details. Queue and History currently use the same underlying listing without distinct default state filtering.
- Complete the requested overview/dashboard statistics: configured/enabled/paused/due boards, active workers, last success and daily synchronization/new/updated counts.
- Recalculate next synchronization timing consistently after success or failure; current scheduling updates it when scheduling or editing configuration.
- Finish configurable retry policy and operational logging for extraction, normalization, ingestion, retries and lifecycle transitions.
- Implement application log/observation retention. `retention_days` currently configures native queue completion deletion, while application event and observation cleanup is absent.
- Provide and document an operational worker health check, startup/environment requirements, shutdown/restart behavior and deployment separation.
- Harden and verify ownership/queue-state consistency, cancellation boundaries and crash recovery before automatic processing is enabled.

## Verification performed during this audit

| Command/check | Result |
| --- | --- |
| `npm run build` | **PASS**, exit 0. Includes TypeScript compilation and production client build. |
| `npm run lint` | **FAIL**, exit 1. TypeScript unused-symbol checks completed; Prettier reports eight files. |
| `npm run test:sync` | **PASS**, exit 0; 17 named controlled checks. PostgreSQL uses disposable port 55444. |
| `node --experimental-strip-types .local-checks/step11/audit-probes.mjs` | **PASS as a diagnostic run**, exit 0; reproduces all three defects above in disposable port 55445. This does not indicate the defects are fixed. |
| `npx playwright test tests/admin-foundation.spec.ts --project=desktop --grep "all workspaces share"` | **FAIL**, exit 1; the existing test still expects the Synchronization page to show `Planned module`. Update the stale expectation and rerun to assess subsequent navigation assertions. |
| Read-only normal local database check | `synchronization_v1` is **not applied**; `public.sync_runs` does not exist on the normal app's port 55433 database. No normal app records were changed. |

Formatting failures: `src/admin/AdminApp.tsx`, `src/admin/ats/BoardWorkspace.tsx`, `src/admin/Dashboard.tsx`, `src/shared/companies.ts`, `server/companies.ts`, `server/jobs/repository.ts`, `server/sync/worker.ts`, and `scripts/verify-sync.mjs`.

The initial sandboxed database test could not connect to localhost. It was rerun with authorized local database access and passed; this is not an outstanding test blocker.

Artifacts: `.local-checks/step11/controlled.json`, `.local-checks/step11/controlled-status-probes.json`, and the focused Playwright failure under `test-results/`.

## Verification and documentation still required

- Process crash/restart and lease-expiry recovery, interrupted ingestion/reconciliation replay, live cancellation, manual import conflicts and sustained distributed concurrency.
- Auto-publication, administrator overrides, duplicate suppression, hidden/draft preservation and manual-job protection through automated synchronization.
- Malformed identities, normalization/storage failures, partial pagination, rule/configuration changes and all provider error classes during lifecycle reconciliation.
- Step 11 authenticated API/security, browser end-to-end and responsive coverage; updated full Steps 1–10 regressions; emitted web Worker smoke and packaging checks after the changes.
- Limited live Greenhouse, Lever global/EU and Ashby verification **through the Step 11 queue and worker**. Step 10 live evidence does not certify this new path. The Step 11 harness has a live mode, but no successful Step 11 live result artifact is present.
- Actual 10/100/500/1,000-board synthetic benchmarks with the required queue, throughput, database, memory and failure measurements. A benchmark mode exists but has no recorded successful result, and its current timing/jitter setup needs review before use.
- `BACKGROUND_WORKERS.md`, `SYNCHRONIZATION_ARCHITECTURE.md`, `JOB_LIFECYCLE_RULES.md`, `QUEUE_CONFIGURATION.md`, `DEPLOYMENT.md` and `docs/QA_REPORT_PHASE_11.md`; update database/publication documentation, README, changelog and task trackers. Only the implementation plan currently describes Step 11; the trackers still identify Step 10 as current.

Default migration behavior keeps global automation paused and existing boards disabled for synchronization. The normal local app migration and worker activation remain separate from the passing disposable-database checks. Final production hosting/deployment remains Step 16 work as specified.
