# server/ats/extraction/engine.ts

Greenhouse extraction.

Source: [server/ats/extraction/engine.ts](../../server/ats/extraction/engine.ts). Snapshot SHA-256: `e0fd51c7e86b60d834c94ac1aea1b3fec21f745355b43f6856f5d1dcb8070969`.

## Exports

- `adapters`
- `extractJobs`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| extractJobs | 39 | `export async function extractJobs( board: BoardSource, fetcher: AtsFetch = fetch, options: { timeoutMs?: number; maxBytes?: number; maxPages?: number; maxDurationMs?: number; maxDetailRequests?: number; greenhouseExistingIds?: () => Promise&lt;ReadonlySet&lt;string>>; } = {}, ): Promise&lt;ExtractionResult>` |
| warn | 92 | `function warn(message: string)` |
| requestWithRetry | 104 | `async function requestWithRetry(targetUrl: string, maxBytes: number)` |
| attempt | 105 | `` |
| fetchDetail | 152 | `async function fetchDetail(detailUrl: string): Promise&lt;DetailFetchResult>` |

## Direct dependencies

- [src/shared/ats.ts](../../src/shared/ats.ts)
- [server/ats/http.ts](../../server/ats/http.ts)
- [server/jobs/admission.ts](../../server/jobs/admission.ts)
- [server/ats/extraction/greenhouse.ts](../../server/ats/extraction/greenhouse.ts)
- [server/ats/extraction/lever.ts](../../server/ats/extraction/lever.ts)
- [server/ats/extraction/ashby.ts](../../server/ats/extraction/ashby.ts)
- [server/ats/extraction/workable.ts](../../server/ats/extraction/workable.ts)
- [server/ats/extraction/teamtailor.ts](../../server/ats/extraction/teamtailor.ts)
- [server/ats/extraction/smartrecruiters.ts](../../server/ats/extraction/smartrecruiters.ts)
- [server/ats/extraction/recruitee.ts](../../server/ats/extraction/recruitee.ts)
- [server/ats/extraction/bamboohr.ts](../../server/ats/extraction/bamboohr.ts)
- [server/ats/extraction/types.ts](../../server/ats/extraction/types.ts)
- [server/ats/extraction/oracle.ts](../../server/ats/extraction/oracle.ts)
- [server/ats/extraction/successfactors.ts](../../server/ats/extraction/successfactors.ts)
- [server/ats/extraction/capgemini.ts](../../server/ats/extraction/capgemini.ts)

## Importing modules

- [scripts/final-qa-baselines.mjs](../../scripts/final-qa-baselines.mjs)
- [scripts/final-qa-load.mjs](../../scripts/final-qa-load.mjs)
- [scripts/final-qa-retest-captures.mjs](../../scripts/final-qa-retest-captures.mjs)
- [scripts/final-qa-source-samples.mjs](../../scripts/final-qa-source-samples.mjs)
- [scripts/qa-ats.mjs](../../scripts/qa-ats.mjs)
- [scripts/verify-ingestion.mjs](../../scripts/verify-ingestion.mjs)
- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [scripts/verify-providers.mjs](../../scripts/verify-providers.mjs)
- [server/ats/extraction/service.ts](../../server/ats/extraction/service.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)
- [tests/career-sources.spec.ts](../../tests/career-sources.spec.ts)
- [tests/extraction.spec.ts](../../tests/extraction.spec.ts)
- [tests/normalization.spec.ts](../../tests/normalization.spec.ts)
- [tests/providers.spec.ts](../../tests/providers.spec.ts)

## Literal SQL and API references





## Validation and errors



Error identifiers: NETWORK_ERROR, PROVIDER_ERROR, PROVIDER_RATE_LIMIT
