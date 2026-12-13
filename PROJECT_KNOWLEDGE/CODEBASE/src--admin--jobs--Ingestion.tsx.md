# src/admin/jobs/Ingestion.tsx

Implementation module in src/admin/jobs.

Source: [src/admin/jobs/Ingestion.tsx](../../src/admin/jobs/Ingestion.tsx). Snapshot SHA-256: `faa580aea69616680e1dfe5d1de34aae41cb6ccbbb06d85a60d9d3149169ec17`.

## Exports

- `IngestionResult`
- `ImportPreview`
- `useJobImport`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| IngestionResult | 26 | `export function IngestionResult({ run }: { run: IngestionRun })` |
| ImportPreview | 101 | `export function ImportPreview({ id, version, }: { id: string; version: string; })` |
| start | 112 | `async function start()` |
| useJobImport | 150 | `export function useJobImport(onImported?: () => void)` |
| start | 157 | `async function start(dryRun = false)` |

## Direct dependencies

- [src/components/ui/collapsible.tsx](../../src/components/ui/collapsible.tsx)
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/dialog.tsx](../../src/components/ui/dialog.tsx)
- `react`
- `react-router-dom`
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [src/shared/jobs.ts](../../src/shared/jobs.ts)
- [src/admin/companies/api.ts](../../src/admin/companies/api.ts)

## Importing modules

- [src/admin/ats/BoardWorkspace.tsx](../../src/admin/ats/BoardWorkspace.tsx)
- [src/admin/ats/ExtractionDialog.tsx](../../src/admin/ats/ExtractionDialog.tsx)
- [src/admin/jobs/StoredJobs.tsx](../../src/admin/jobs/StoredJobs.tsx)

## Literal SQL and API references



- `/api/admin/boards/`
- `/api/admin/ingestion/previews/`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
