# src/shared/admin.ts

Implementation module in src/shared.

Source: [src/shared/admin.ts](../../src/shared/admin.ts). Snapshot SHA-256: `4666d3d13e14bc887a8932b1d32a5ddbd5e646dd1b55b1d9453d22d95a0b6ffd`.

## Exports

- `adminDefaults`
- `AdminConfiguration`
- `adminInput`
- `recordInput`
- `requireUuid`
- `boundedPage`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| adminInput | 23 | `export function adminInput(value: unknown)` |
| recordInput | 87 | `export function recordInput(value: unknown, allowed: string[])` |
| requireUuid | 97 | `export function requireUuid(value: string)` |
| boundedPage | 102 | `export function boundedPage(params: URLSearchParams)` |

## Direct dependencies

- [src/shared/companies.ts](../../src/shared/companies.ts)

## Importing modules

- [scripts/verify-admin-completion.mjs](../../scripts/verify-admin-completion.mjs)
- [server/admin/repository.ts](../../server/admin/repository.ts)
- [server/admin/service.ts](../../server/admin/service.ts)
- [server/imports/csv.ts](../../server/imports/csv.ts)
- [server/imports/repository.ts](../../server/imports/repository.ts)
- [server/monitoring/repository.ts](../../server/monitoring/repository.ts)
- [src/admin/AdministrationPages.tsx](../../src/admin/AdministrationPages.tsx)
- [src/shared/imports.ts](../../src/shared/imports.ts)

## Literal SQL and API references





## Validation and errors

`requireUuid`

Error identifiers: INVALID_ID, INVALID_INPUT, INVALID_PAGE, INVALID_SETTING, VERSION_REQUIRED
