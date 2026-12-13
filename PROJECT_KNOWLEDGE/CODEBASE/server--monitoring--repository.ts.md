# server/monitoring/repository.ts

Monitoring, in-app alerts, users and audit.

Source: [server/monitoring/repository.ts](../../server/monitoring/repository.ts). Snapshot SHA-256: `f31edbf0e211329eaf0bf9f24cd4084a9db955da23f80d41ad7adbbaeaf95e35`.

## Exports

- `createMonitoringRepository`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| createMonitoringRepository | 19 | `export function createMonitoringRepository(pool: Pool)` |
| configuration | 20 | `async function configuration(): Promise&lt;AdminConfiguration>` |
| range | 27 | `function range(params: URLSearchParams)` |
| providers | 47 | `async function providers(params = new URLSearchParams())` |
| queue | 71 | `async function queue(params = new URLSearchParams())` |
| quality | 117 | `async function quality(params = new URLSearchParams())` |
| freshness | 180 | `async function freshness()` |
| boards | 187 | `async function boards()` |
| collect | 196 | `async function collect()` |
| sample | 419 | `async function sample()` |
| overview | 465 | `async function overview(params = new URLSearchParams())` |
| listAlerts | 493 | `async function listAlerts(params = new URLSearchParams())` |
| alertAction | 520 | `async function alertAction( actor: string, id: string, action: string, note: unknown, version: unknown, )` |

## Direct dependencies

- `pg`
- [src/shared/companies.ts](../../src/shared/companies.ts)
- [src/shared/admin.ts](../../src/shared/admin.ts)
- [server/imports/repository.ts](../../server/imports/repository.ts)
- [server/jobs/effective.ts](../../server/jobs/effective.ts)

## Importing modules

- [scripts/verify-admin-completion.mjs](../../scripts/verify-admin-completion.mjs)
- [server/admin/service.ts](../../server/admin/service.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)
- [tests/admin-completion.spec.ts](../../tests/admin-completion.spec.ts)

## Literal SQL and API references

- `directapply_auth.admin_queue_state`
- `directapply_auth.classification_queue_state`
- `directapply_auth.sync_queue_state`
- `public.admin_settings`
- `public.admin_tasks`
- `public.classification_tasks`
- `public.companies`
- `public.company_boards`
- `public.company_import_batches`
- `public.company_sync_schedules`
- `public.job_duplicate_candidates`
- `public.job_effective_locations`
- `public.job_effective_values`
- `public.jobs`
- `public.monitoring_snapshots`
- `public.normalization_rule_versions`
- `public.operational_alerts`
- `public.sync_board_settings`
- `public.sync_runs`
- `public.sync_workers`



## Validation and errors



Error identifiers: INVALID_ALERT_ACTION, INVALID_DATE, INVALID_FILTER, INVALID_TASK_TYPE, VERSION_CONFLICT
