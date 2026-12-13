# src/shared/sync.ts

Implementation module in src/shared.

Source: [src/shared/sync.ts](../../src/shared/sync.ts). Snapshot SHA-256: `b3290540cafa0354bbd3fbe389254647000f1aaf113351d8057e29ceef8dec80`.

## Exports

- `CompanyScheduleInput`
- `companyScheduleDefaults`
- `syncDefaults`
- `SyncSettings`
- `syncInput`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| syncInput | 31 | `export function syncInput( value: unknown, board = false, ): Record&lt;string, unknown>` |

## Direct dependencies

- [src/shared/companies.ts](../../src/shared/companies.ts)

## Importing modules

- [server/sync/repository.ts](../../server/sync/repository.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)
- [src/admin/companies/CompanyForm.tsx](../../src/admin/companies/CompanyForm.tsx)
- [src/admin/companies/CompanyScheduleFields.tsx](../../src/admin/companies/CompanyScheduleFields.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: COMPANY_SCHEDULE_REQUIRED, INVALID_INPUT, VERSION_REQUIRED
