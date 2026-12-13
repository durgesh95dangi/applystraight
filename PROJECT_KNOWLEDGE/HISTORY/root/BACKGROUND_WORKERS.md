# Historical document: BACKGROUND_WORKERS.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](BACKGROUND_WORKERS.md.original.txt).

---

# Background workers

Step 13 reuses this same worker and PostgreSQL/pg-boss deployment for queue `job-classification`; there is no additional service. Relevant ingestion changes create durable intents. Classification uses native attempt fencing, bounded batches/retries, content/override fingerprints and protected corrections. After migration, restart the worker and launch an impact-previewed backfill from Job Intelligence. [Details](../docs/STEP_13_IMPLEMENTATION.md#worker-integration-and-recovery).

Step 11 uses pg-boss 12.40, PostgreSQL 17 and an independent Node process (Node >=22.18). The web app remains the existing React/Vite/Cloudflare Worker application. A continuous Node process must run on a compatible host; the serverless web Worker is not its host. No hosting service has been purchased or deployed.

Run trusted migrations with `npm run db:migrate` and the private owner `DATABASE_URL`. The runner initializes `directapply_queue` once and applies both synchronization migrations without resetting existing records. Create a separate private LOGIN, grant it `directapply_worker`, and set its connection string in `SYNC_DATABASE_URL`. Do not grant that group to the web login or embed credentials in browser assets. The migrations create a NOLOGIN group, not a password-bearing account.

- Development and production worker: `npm run sync:worker`. It includes the distributed scheduler.
- Optional dedicated scheduler: `npm run sync:scheduler`. Multiple schedulers are safe; a separate scheduler is not required.
- One bounded cycle: `npm run sync:worker -- --once`.
- Monitoring: `npm run sync:health`. Exit 0 requires a worker heartbeat within 90 seconds and no expired running application attempts; exit 1 reports unavailable/unhealthy service. Output contains counts and codes only.
- Local development convenience: start `npm run dev`, then `npm run sync:local` (or `npm run sync:local:health`). This reads the private per-workspace local keys, provisions only the local restricted login, and keeps its password outside the repository. Production uses `SYNC_DATABASE_URL` instead.
- Controlled integration/recovery checks: `npm run test:sync`.

Worker startup requires `SYNC_DATABASE_URL`, validates connectivity and uses `SET ROLE directapply_worker`. It does not load Better Auth cookies or impersonate an administrator. The pool has 24 connections per process; size database capacity for the number of processes plus web connections. Global task/provider limits coordinate across instances, so adding processes does not multiply those limits.

Heartbeat runs every 15 seconds. Application attempts expire after 60 seconds; pg-boss heartbeat expiry is 60 seconds and absolute active-job expiry is 180 seconds. An expired attempt cannot be renewed. Every ingestion transaction and lifecycle transaction verifies the application token and matching live native queue attempt. Native expiry makes interrupted jobs eligible for retry. Persistent per-logical-run outcomes and reconciliation markers make retries idempotent after committed work.

SIGINT/SIGTERM stops the claim loop, lets the current bounded cycle finish, clears heartbeat and records shutdown. Give the host a shutdown grace period sufficient for its bounded extraction plus database work (recommend 240 seconds); forced termination is recovered through native queue expiry. The worker emits safe structured JSON and persists correlated events. Credentials, cookies and raw ATS descriptions are excluded.

Recurring scraping is controlled only at company level. Add Company includes an editable schedule, enabled by default at 09:00 and 21:00 Asia/Kolkata. Saving without a custom schedule creates those company-owned daily times in the database. Administrators can change them or disable recurrence in the form, or later in the company’s Synchronization tab. Companies without an enabled daily schedule are not automatically scraped. Sync Now is a company-scoped explicit action. There is no global scheduling toggle, pause or default scrape interval.

## Company daily run times

Open Companies → company → Synchronization (or choose “Synchronization schedule” in its row menu). Enable recurring synchronization, choose one, two or three daily runs, select a timezone and edit each run time. India Standard Time is the default. Save company schedule; the next future daily slot is calculated from the database clock. Sync Now queues all enabled, connected boards immediately, without enabling recurring scraping.

The persistent `company_sync_schedules` table stores timezone, daily times, next run, enabled state and a version for concurrent-edit protection. The scheduler queues all eligible boards for a due active company, including boards added after the schedule was saved, and advances the company to its next daily slot. Legacy board enable/interval/pause settings no longer drive scheduling; disabled or disconnected boards and inactive companies remain ineligible. Disabling a company schedule prevents automatic dispatch and skips queued scheduled work that has not started. Missed slots after downtime result in one catch-up dispatch, not a replay of every missed time. An already active board task is reused.

The Synchronization page is for monitoring queue/history and workers. Global settings and board scheduling mutation endpoints are removed. Worker resource limits, retry and lifecycle safety defaults remain internal configuration. Worker and scheduler processes must stay running. Actual starts can follow the company scheduled time by the scheduler poll interval and queue/provider limits.

Bulk recurring enable/disable, interval changes and bulk Sync Now are removed. CSV import configures and optionally verifies boards; it does not trigger an immediate job scrape. Newly created companies receive the same company-owned daily default through the database creation trigger. Imports that reuse an existing company preserve its schedule. Scraping still requires an active company and an enabled, connected board.

Migration `20261204010000_company_daily_schedules.sql` is additive and included in the local migration runner. It preserves existing company, board, job and history records, restricts schedule writes to authorized administrators, and grants the worker only scheduling-timestamp updates. Audit events record company schedule changes.

## Company scraping metrics

Each company details page displays four database-backed metrics above its tabs. Total scraped jobs counts unique stored ATS jobs, including closed jobs and excluding manual entries. New jobs in the last 24 hours uses the original discovery timestamp, so repeat imports and edits do not increase it. Successful and failed syncs count board runs whose terminal completion timestamp is within the rolling last 24 hours; partial, cancelled, skipped, running and retrying runs are excluded. A company with several boards can have several runs per scheduled time. Sync counts use retained history. Refresh the company page after an operation finishes to update the cards.

Migration `20261204020000_company_only_scheduling.sql` retires global scheduling keys and legacy board deadlines without changing existing company schedules or permanent jobs. It cancels pending legacy automatic work without an enabled company schedule. Enabled company schedules now run without a global pause.

Migration `20261204030000_company_default_schedule.sql` installs the company-creation trigger and audits default schedule creation. Existing companies are not backfilled or overwritten. The create API accepts optional `sync_schedule` with `enabled`, `timezone` and `daily_times`; overrides are validated and saved in the same transaction as the company. Invalid schedule input rolls back the company, schedule and audit writes. Worker schedule-configuration permissions remain unchanged.
