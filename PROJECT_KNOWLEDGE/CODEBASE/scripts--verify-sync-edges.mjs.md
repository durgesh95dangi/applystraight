# scripts/verify-sync-edges.mjs

Operator, development or verification entry point; read side effects before execution.

Source: [scripts/verify-sync-edges.mjs](../../scripts/verify-sync-edges.mjs). Snapshot SHA-256: `366fc1724dd1ce5e09d17d91086726b31e61e3a7769d6700597e8ff1d21de38d`.

## Exports

- `verifySyncEdges`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| verifySyncEdges | 12 | `export async function verifySyncEdges({ owner, web, runtime, repo, board, actor, report, config, })` |
| record | 22 | `name` |
| fake | 27 | `url` |
| get | 53 | `id` |
| run | 56 | `target = b` |
| setCompanyEnabled | 61 | `enabled` |

## Direct dependencies

- [server/sync/company-schedules.ts](../../server/sync/company-schedules.ts)
- `node:assert/strict`
- `node:crypto`
- `node:child_process`
- `node:events`
- `pg`
- [server/sync/worker.ts](../../server/sync/worker.ts)
- [server/sync/service.ts](../../server/sync/service.ts)
- [server/jobs/management.ts](../../server/jobs/management.ts)
- [server/jobs/runs.ts](../../server/jobs/runs.ts)
- [tests/fixtures/providers.ts](../../tests/fixtures/providers.ts)

## Importing modules

- [scripts/verify-sync.mjs](../../scripts/verify-sync.mjs)

## Literal SQL and API references

- `directapply_queue.job`
- `directapply_queue.queue`
- `public.company_boards`
- `public.company_sync_schedules`
- `public.job_effective_values`
- `public.job_overrides`
- `public.jobs`
- `public.normalization_rule_versions`
- `public.sync_board_settings`
- `public.sync_events`
- `public.sync_runs`

- `/api/admin/companies/`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
