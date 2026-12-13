# server/ats/extraction/preview.ts

Implementation module in server/ats/extraction.

Source: [server/ats/extraction/preview.ts](../../server/ats/extraction/preview.ts). Snapshot SHA-256: `c418191da2ec0a877b78ce96daab17fc32d8dee7cd086dfa8de00be2981b1b47`.

## Exports

- `extractionPreview`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| project | 7 | `function project(job: ExtractedJob): PreviewJob` |
| clip | 9 | `function clip(text: string, max: number)` |
| first | 14 | `function first&lt;T>(rows: T[] \| null)` |
| names | 18 | `rows: ExtractedJob["source_offices"]` |
| extractionPreview | 65 | `export function extractionPreview( result: ExtractionResult, company: string, board: string, ): ExtractionPreview` |

## Direct dependencies

- [src/shared/extraction.ts](../../src/shared/extraction.ts)
- [server/ats/extraction/types.ts](../../server/ats/extraction/types.ts)

## Importing modules

- [scripts/qa-ats.mjs](../../scripts/qa-ats.mjs)
- [server/ats/extraction/service.ts](../../server/ats/extraction/service.ts)
- [tests/extraction.spec.ts](../../tests/extraction.spec.ts)
- [tests/providers.spec.ts](../../tests/providers.spec.ts)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
