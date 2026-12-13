# server/intelligence/csv.ts

Implementation module in server/intelligence.

Source: [server/intelligence/csv.ts](../../server/intelligence/csv.ts). Snapshot SHA-256: `04bff26150d55836446fd9d168573f5cb8cc6e68f89ee81e5f4dc2767257d2b7`.

## Exports

- `exportIntelligence`
- `parseIntelligenceCsv`
- `importIntelligence`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| exportIntelligence | 17 | `export async function exportIntelligence( pool: Pool, kind: IntelligenceKind, template = false, )` |
| parseIntelligenceCsv | 35 | `export function parseIntelligenceCsv(csv: unknown, kind: IntelligenceKind)` |
| importIntelligence | 85 | `export async function importIntelligence( pool: Pool, kind: IntelligenceKind, csv: unknown, actor: string, version: unknown, preview: boolean, )` |

## Direct dependencies

- `csv-parse/sync`
- `pg`
- [src/shared/companies.ts](../../src/shared/companies.ts)
- [src/shared/intelligence.ts](../../src/shared/intelligence.ts)
- [server/imports/csv.ts](../../server/imports/csv.ts)
- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)

## Importing modules

- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [server/intelligence/service.ts](../../server/intelligence/service.ts)

## Literal SQL and API references





## Validation and errors

`parseIntelligenceCsv`

Error identifiers: See delegated service/error types; no literal codes discovered.
