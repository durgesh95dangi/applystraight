# server/normalization/temporary.ts

Implementation module in server/normalization.

Source: [server/normalization/temporary.ts](../../server/normalization/temporary.ts). Snapshot SHA-256: `03cde9d6a5e245599356552eaf1a5e17795a52fdecfd5c9ace6919f32cb3237e`.

## Exports

- `temporaryExtractions`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| prune | 19 | `function prune(now: number)` |
| temporaryExtractions | 23 | `export function temporaryExtractions(secret: string)` |
| save | 28 | `save( actor: string, board: string, version: number, result: ExtractionSummary & { jobs: ExtractedJob[] }, maxRows: number, )` |
| read | 74 | `read(id: string, actor: string)` |

## Direct dependencies

- `node:crypto`
- [server/ats/extraction/types.ts](../../server/ats/extraction/types.ts)
- [src/shared/extraction.ts](../../src/shared/extraction.ts)
- [src/shared/normalization.ts](../../src/shared/normalization.ts)

## Importing modules

- [server/ats/service.ts](../../server/ats/service.ts)
- [server/jobs/service.ts](../../server/jobs/service.ts)
- [server/normalization/service.ts](../../server/normalization/service.ts)
- [tests/normalization.spec.ts](../../tests/normalization.spec.ts)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
