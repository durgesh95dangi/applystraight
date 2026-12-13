# server/sync/service.ts

Implementation module in server/sync.

Source: [server/sync/service.ts](../../server/sync/service.ts). Snapshot SHA-256: `77e1d7ee767da033bde6fe8050b3e6feb0b6fa81268d81fb4d3fc9ebe634eedc`.

## Exports

- `createSyncService`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| createSyncService | 7 | `export function createSyncService( pool: Pool, authorize: (request: Request) => Promise&lt;{ id: string }>, )` |

## Direct dependencies

- [server/sync/company-schedules.ts](../../server/sync/company-schedules.ts)
- `pg`
- [server/input.ts](../../server/input.ts)
- [src/shared/companies.ts](../../src/shared/companies.ts)
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [server/sync/repository.ts](../../server/sync/repository.ts)

## Importing modules

- [scripts/verify-admin-completion.mjs](../../scripts/verify-admin-completion.mjs)
- [scripts/verify-sync-edges.mjs](../../scripts/verify-sync-edges.mjs)
- [server/auth.ts](../../server/auth.ts)

## Literal SQL and API references

- `directapply_auth.rateLimit`
- `public.companies`
- `public.company_boards`
- `public.jobs`
- `public.sync_runs`

- `/api/admin/sync`

## Validation and errors



Error identifiers: INVALID_INPUT, RATE_LIMIT
