# server/admin/service.ts

Implementation module in server/admin.

Source: [server/admin/service.ts](../../server/admin/service.ts). Snapshot SHA-256: `d3af3dc7a98fe4601607b8cd1f641a3dacfa8db91d7c781bfd727ec9ee9baadb`.

## Exports

- `createAdministrationService`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| csv | 9 | `function csv(body: string, name: string)` |
| bytes | 18 | `async function bytes(request: Request, maximum: number)` |
| createAdministrationService | 55 | `export function createAdministrationService( pool: Pool, authorize: (request: Request) => Promise&lt;{ id: string }>, )` |

## Direct dependencies

- `pg`
- [src/shared/companies.ts](../../src/shared/companies.ts)
- [src/shared/admin.ts](../../src/shared/admin.ts)
- [server/input.ts](../../server/input.ts)
- [server/imports/repository.ts](../../server/imports/repository.ts)
- [server/imports/csv.ts](../../server/imports/csv.ts)
- [server/monitoring/repository.ts](../../server/monitoring/repository.ts)
- [server/admin/repository.ts](../../server/admin/repository.ts)

## Importing modules

- [server/auth.ts](../../server/auth.ts)

## Literal SQL and API references

- `directapply_auth.rateLimit`

- `/api/admin/audit-logs`
- `/api/admin/companies/bulk`
- `/api/admin/company-imports`
- `/api/admin/company-imports/template`
- `/api/admin/monitoring`
- `/api/admin/monitoring/alerts`
- `/api/admin/monitoring/refresh`
- `/api/admin/settings`
- `/api/admin/users`

## Validation and errors



Error identifiers: INVALID_FILENAME, INVALID_ROWS, RATE_LIMIT
