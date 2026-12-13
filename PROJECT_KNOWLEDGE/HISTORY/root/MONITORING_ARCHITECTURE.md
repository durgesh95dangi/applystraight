# Historical document: MONITORING_ARCHITECTURE.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](MONITORING_ARCHITECTURE.md.original.txt).

---

# Monitoring architecture

Step 12 retains the existing Cloudflare web Worker and independent Node synchronization worker. Monitoring uses PostgreSQL observations, not browser session state or fabricated healthy values.

## Collection

The worker samples on its configured monitoring interval during maintenance cycles; administrators can request a fresh sample. Scheduler execution time, duration, next expectation and configured concurrency are persisted. Worker heartbeats record actual processes, stopped state, age, active tasks and completion counts. Expired application leases and native pg-boss state distinguish pending, delayed, running, retrying, failed, completed and abandoned work.

`monitoring_snapshots` contains the latest successful observation. Missing observations and observations older than twice the configured polling period display **unknown**. The database query latency is measured during collection. A failed collection cannot certify database health.

The Monitoring workspace has Overview, Providers, Queue, Workers, Freshness, Quality, Imports and Alerts. Provider statistics separate Greenhouse, Lever global, Lever EU and Ashby, with request timing from actual extraction telemetry, outcomes, rate limits, configuration failures and last successful/failed run. Historical failure totals remain historical; recovered boards do not keep current cohort-degradation alerts open. A single failing board does not establish provider-wide degradation.

Freshness uses permanent `first_seen_at` for discovery, `last_seen_at` for observations, and distinct provider/platform publication clocks. “Today” uses Asia/Kolkata. Board staleness is relative to its configured effective interval and only flags enabled schedules on active companies. Quality uses reusable effective job values, publication validation, role/location classifications, conflicts and duplicate state. Missing salary is informational and does not invalidate a job. Duplicate candidates respect the same selected job scope. Quality can be filtered and grouped by company, board, provider, category or normalization status. Provider date filters are UTC and reject invalid dates and ranges over a year.

## Independent database-outage detection

Run `npm run sync:health` with the private `SYNC_DATABASE_URL`, or `npm run sync:local:health` locally. This process returns JSON and exits nonzero for unavailable PostgreSQL, absent workers, inactive required scheduler or expired attempts. Database credentials are omitted from output. It combines sync and administrative queue counts.

A database-backed alert cannot persist while the database itself is unavailable. The independent command and application logs are the local mechanism; a deployed supervisor/uptime system must execute it and notify operators outside the failed database. No external monitoring service or hosted deployment is provisioned by this step.

## Reliability and scale

Collectors are serialized with a PostgreSQL advisory transaction lock. Alerts use unique persistent keys and cooldowns; acknowledged and resolved states do not replace actual condition checks. Provider and board controls reuse existing settings rather than conflicting copies. Snapshots are bounded; history, audit, imports and preview tables use server-side pagination. Collection includes up to 10,000 configured boards and 100 worker identities; larger installations require pagination/aggregation work before scale-up.

See [alerts](OPERATIONAL_ALERTS.md), [import operations](BULK_COMPANY_IMPORT.md), [worker operations](BACKGROUND_WORKERS.md) and [QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_12.md).
