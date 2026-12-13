# server/sync/company-schedules.ts

Company daily schedules and Sync Now.

Source: [server/sync/company-schedules.ts](../../server/sync/company-schedules.ts). Snapshot SHA-256: `7e33c8c579a6c5991050f16e7597400e6b693e596729695bc2839851003ead72`.

## Exports

- `createCompanyScheduleRepository`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| validId | 4 | `id: string` |
| createCompanyScheduleRepository | 6 | `export function createCompanyScheduleRepository(pool: Pool)` |
| get | 7 | `async function get(id: string, db: Pick&lt;Pool, "query"> \| PoolClient = pool)` |
| save | 36 | `async function save( id: string, actor: string, raw: unknown, transaction?: PoolClient, )` |

## Direct dependencies

- `pg`
- [src/shared/companies.ts](../../src/shared/companies.ts)
- [server/imports/repository.ts](../../server/imports/repository.ts)

## Importing modules

- [scripts/verify-admin-completion.mjs](../../scripts/verify-admin-completion.mjs)
- [scripts/verify-sync-edges.mjs](../../scripts/verify-sync-edges.mjs)
- [scripts/verify-sync.mjs](../../scripts/verify-sync.mjs)
- [server/companies/repository.ts](../../server/companies/repository.ts)
- [server/sync/service.ts](../../server/sync/service.ts)

## Literal SQL and API references

- `directapply_auth.next_company_sync`
- `public.companies`
- `public.company_sync_schedules`
- `public.sync_settings`



## Validation and errors



Error identifiers: INVALID_INPUT, NOT_FOUND, STALE_VERSION
