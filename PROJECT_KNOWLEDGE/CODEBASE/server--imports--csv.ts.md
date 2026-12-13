# server/imports/csv.ts

Implementation module in server/imports.

Source: [server/imports/csv.ts](../../server/imports/csv.ts). Snapshot SHA-256: `8ffd4ca2420e0d96000976128b9198a981b5872c92496b4bdaa50afcfdc96fca`.

## Exports

- `parseCompanyCsv`
- `ValidatedImport`
- `validateImportRow`
- `csvExport`
- `companyTemplate`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| parseCompanyCsv | 18 | `export function parseCompanyCsv( bytes: Uint8Array, filename: string, mime: string, config: AdminConfiguration, )` |
| validateImportRow | 103 | `export function validateImportRow( source: Record&lt;string, string>, mapping: Record&lt;string, string>, _minimumInterval: number, ): ValidatedImport` |
| csvExport | 233 | `export function csvExport(headers: string[], rows: unknown[][])` |
| cell | 234 | `value: unknown` |
| companyTemplate | 252 | `export function companyTemplate()` |

## Direct dependencies

- `csv-parse/sync`
- [src/shared/companies.ts](../../src/shared/companies.ts)
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [src/shared/admin.ts](../../src/shared/admin.ts)
- [src/shared/imports.ts](../../src/shared/imports.ts)

## Importing modules

- [scripts/verify-admin-completion.mjs](../../scripts/verify-admin-completion.mjs)
- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [server/admin/repository.ts](../../server/admin/repository.ts)
- [server/admin/service.ts](../../server/admin/service.ts)
- [server/imports/repository.ts](../../server/imports/repository.ts)
- [server/intelligence/csv.ts](../../server/intelligence/csv.ts)

## Literal SQL and API references





## Validation and errors

`parseCompanyCsv`, `validateImportRow`

Error identifiers: ATS_CONFLICT, INVALID_ATS, INVALID_BOARD_NAME, INVALID_COMPANY, INVALID_CSV_FILE, INVALID_HEADERS, INVALID_REGION
