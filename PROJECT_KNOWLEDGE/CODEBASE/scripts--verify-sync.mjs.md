# scripts/verify-sync.mjs

Operator, development or verification entry point; read side effects before execution.

Source: [scripts/verify-sync.mjs](../../scripts/verify-sync.mjs). Snapshot SHA-256: `cc7498519970b09e496dbad36bfeea96d5066feade50518eae88d0736936a1ba`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| enableCompany | 40 | `async function enableCompany(b, actor)` |
| countQueries | 51 | `pool` |
| check | 66 | `name, fn` |
| fetcher | 72 | `url` |
| liveFetch | 125 | `url, options` |
| board | 165 | `async function board( provider = "ashby", identifier = "sync-ashby", region = "global", )` |
| run | 203 | `async function run(b)` |

## Direct dependencies

- [server/sync/company-schedules.ts](../../server/sync/company-schedules.ts)
- `node:assert/strict`
- `node:crypto`
- `node:fs/promises`
- `node:os`
- `node:path`
- `embedded-postgres`
- `pg`
- [scripts/migrate.mjs](../../scripts/migrate.mjs)
- [server/sync/worker.ts](../../server/sync/worker.ts)
- [server/sync/repository.ts](../../server/sync/repository.ts)
- [server/companies/repository.ts](../../server/companies/repository.ts)
- [server/ats/repository.ts](../../server/ats/repository.ts)
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [tests/fixtures/providers.ts](../../tests/fixtures/providers.ts)
- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)
- [scripts/verify-sync-edges.mjs](../../scripts/verify-sync-edges.mjs)
- [server/ats/tester.ts](../../server/ats/tester.ts)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.user`
- `directapply_queue.job`
- `public.company_boards`
- `public.company_sync_schedules`
- `public.jobs`
- `public.sync_runs`



## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
