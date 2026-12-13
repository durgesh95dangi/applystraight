# Historical document: SYNCHRONIZATION_ARCHITECTURE.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](SYNCHRONIZATION_ARCHITECTURE.md.original.txt).

---

# Synchronization architecture

The scheduler, queue processor and browser are independent. The existing public provider adapters, normalization engine, atomic ingestion repository, duplicate detector and effective-data resolver remain shared with manual imports.

1. A protected request or scheduler creates a logical `sync_runs` intent. A partial unique index permits one pending/running/retry intent per board. Scheduler transactions use an advisory lock and row locks; missed intervals coalesce into one task.
2. Dispatch inserts the native pg-boss job and marks the intent dispatched in the same PostgreSQL transaction. Native job ID equals logical run ID. The payload contains only `run_id`; provider endpoints and job bodies never come from a queue request.
3. Native fetch coordinates provider groups. A database advisory lock coordinates global claim capacity. Default global limits are three tasks and two tasks per provider across all instances, stricter than a per-process cap.
4. An attempt takes the same per-board transaction advisory lock used by manual extraction. Existing ingestion leases prevent overlap with manual imports. Worker eligibility rechecks company status, board enabled/connected state and scheduled-board settings.
5. The worker captures configuration, extracts bounded public responses, collects trustworthy identities independently of mapping, loads an immutable normalization version, and ingests in batches of 100 using existing atomic upserts.
6. Lease checks validate the worker SQL role, token, logical status, cancellation, application expiry, native state/attempt, native heartbeat and absolute expiry. Board versions and normalization versions are revalidated before writes and reconciliation.
7. Reliable complete snapshots reconcile missing jobs conservatively. Partial/failed snapshots cannot increment missing counters or close jobs. Individually valid observations may still update stored jobs.
8. Completion updates queue state, logical history, ingestion completion and board timing transactionally. Retry reuses the logical ID. `sync_job_results` preserves per-identity outcomes and `reconciled_at` prevents applying a complete observation twice.

`sync_runs` is durable reporting/intent history; pg-boss owns executable queue state. Reported queue state and retry date are joined from the native queue through a read-only protected function. Priority adjustments update the native queue and report together. Private tokens and anomaly identity cohorts are removed from every browser response.

The admin module provides overview, queue, running, terminal history, failures, workers and settings. Date filters use UTC; daily dashboard totals use Asia/Kolkata. Record outcome counts are mutually exclusive (new, source updated, normalization only, unchanged); missing/closed/reopened/publication counts are lifecycle dimensions and must not be summed into a job total.

Application events, observed identities and per-run identity outcomes are pruned in bounded batches after the configured log retention for terminal runs. Aggregate history and permanent jobs remain stored. Native completed/queued retention is configured when a job is dispatched. Active attempts are excluded from cleanup.
