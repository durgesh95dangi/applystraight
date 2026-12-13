# src/shared/imports.ts

Implementation module in src/shared.

Source: [src/shared/imports.ts](../../src/shared/imports.ts). Snapshot SHA-256: `aa75be360a9e361cf5b54354659069403f9d9eee0a70580448031b9a361b3d64`.

## Exports

- `importFields`
- `ImportField`
- `importDefaults`
- `ImportPreferences`
- `importPreferences`
- `mappingSuggestions`
- `importMapping`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| importPreferences | 32 | `export function importPreferences(raw: unknown): ImportPreferences` |
| mappingSuggestions | 81 | `export function mappingSuggestions(headers: string[])` |
| importMapping | 107 | `export function importMapping(value: unknown, headers: string[])` |

## Direct dependencies

- [src/shared/companies.ts](../../src/shared/companies.ts)
- [src/shared/admin.ts](../../src/shared/admin.ts)

## Importing modules

- [scripts/verify-admin-completion.mjs](../../scripts/verify-admin-completion.mjs)
- [server/imports/csv.ts](../../server/imports/csv.ts)
- [server/imports/repository.ts](../../server/imports/repository.ts)
- [server/imports/worker.ts](../../server/imports/worker.ts)
- [src/admin/imports/CompanyImportPage.tsx](../../src/admin/imports/CompanyImportPage.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: INVALID_MAPPING, INVALID_PREFERENCES, REQUIRED_MAPPING, UPDATE_FIELDS_REQUIRED
