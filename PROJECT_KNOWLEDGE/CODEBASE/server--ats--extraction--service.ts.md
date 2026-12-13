# server/ats/extraction/service.ts

Implementation module in server/ats/extraction.

Source: [server/ats/extraction/service.ts](../../server/ats/extraction/service.ts). Snapshot SHA-256: `e05d6b8eb435c48db8d3434d664d9e240321347e4e3cea75386fbf2efa9bd499`.

## Exports

- `fetchBoardJobs`
- `extractionEligible`
- `createExtractionService`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| fetchBoardJobs | 14 | `export async function fetchBoardJobs( repository: ReturnType&lt;typeof createBoardRepository>, board: CompanyBoard, actor: string, fetcher?: AtsFetch, selectiveGreenhouse = false, )` |
| extractionEligible | 64 | `export function extractionEligible(board: CompanyBoard, version: unknown)` |
| createExtractionService | 96 | `export function createExtractionService( pool: Pool, repository: ReturnType&lt;typeof createBoardRepository>, fetcher?: AtsFetch, cache?: ReturnType&lt; typeof import("../../normalization/temporary.ts").temporaryExtractions >, )` |

## Direct dependencies

- `pg`
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [server/security.ts](../../server/security.ts)
- [server/ats/repository.ts](../../server/ats/repository.ts)
- [server/ats/http.ts](../../server/ats/http.ts)
- [server/ats/extraction/engine.ts](../../server/ats/extraction/engine.ts)
- [server/ats/extraction/preview.ts](../../server/ats/extraction/preview.ts)

## Importing modules

- [server/ats/service.ts](../../server/ats/service.ts)
- [server/jobs/service.ts](../../server/jobs/service.ts)
- [server/normalization/service.ts](../../server/normalization/service.ts)

## Literal SQL and API references

- `directapply_auth.rateLimit`
- `public.jobs`



## Validation and errors

`extractionEligible`

Error identifiers: STALE_VERSION
