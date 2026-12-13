# src/admin/ats/ExtractionDialog.tsx

Greenhouse extraction; Lever Global/EU and Ashby adapters.

Source: [src/admin/ats/ExtractionDialog.tsx](../../src/admin/ats/ExtractionDialog.tsx). Snapshot SHA-256: `82c7e7d023a03a998c763e4326161f72e14f0de1d744dcbccfc2ae7f63941cf9`.

## Exports

- `useExtraction`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| when | 36 | `function when(value: string \| null)` |
| JobDetails | 39 | `function JobDetails({ job, company, extractedAt, }: { job: PreviewJob; company: string; extractedAt: string; })` |
| Results | 120 | `function Results({ result }: { result: ExtractionPreview })` |
| normalize | 124 | `async function normalize()` |
| useExtraction | 385 | `export function useExtraction()` |
| clear | 391 | `function clear()` |
| expire | 408 | `function expire()` |
| start | 426 | `async function start(selected: CompanyBoard)` |

## Direct dependencies

- [src/components/ui/collapsible.tsx](../../src/components/ui/collapsible.tsx)
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/ui/input.tsx](../../src/components/ui/input.tsx)
- [src/components/ui/select-field.tsx](../../src/components/ui/select-field.tsx)
- [src/components/ui/table.tsx](../../src/components/ui/table.tsx)
- [src/components/ui/dialog.tsx](../../src/components/ui/dialog.tsx)
- `react`
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [src/shared/extraction.ts](../../src/shared/extraction.ts)
- [src/admin/companies/api.ts](../../src/admin/companies/api.ts)
- [src/shared/normalization.ts](../../src/shared/normalization.ts)
- [src/admin/normalization/NormalizedPreview.tsx](../../src/admin/normalization/NormalizedPreview.tsx)
- [src/admin/normalization/review.ts](../../src/admin/normalization/review.ts)
- [src/admin/normalization/normalization.css](../../src/admin/normalization/normalization.css)
- [src/admin/jobs/Ingestion.tsx](../../src/admin/jobs/Ingestion.tsx)

## Importing modules

- [src/admin/ats/BoardWorkspace.tsx](../../src/admin/ats/BoardWorkspace.tsx)

## Literal SQL and API references



- `/api/admin/boards/`
- `/api/admin/normalization/extractions/`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
