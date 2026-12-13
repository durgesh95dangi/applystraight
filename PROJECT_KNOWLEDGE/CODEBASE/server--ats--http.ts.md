# server/ats/http.ts

Implementation module in server/ats.

Source: [server/ats/http.ts](../../server/ats/http.ts). Snapshot SHA-256: `aac564690b64b5f6d7c7eedb69adaecab7973479dad0ad2ca81c34953d1cfe7b`.

## Exports

- `AtsFetch`
- `ProviderError`
- `requestAtsJson`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| isAllowedAtsHost | 27 | `function isAllowedAtsHost(hostname: string)` |
| requestAtsJson | 73 | `export async function requestAtsJson( endpoint: string, fetcher: AtsFetch = fetch, options: { timeoutMs?: number; maxBytes?: number } = {}, )` |

## Direct dependencies

- [server/ats/sap-search.ts](../../server/ats/sap-search.ts)

## Importing modules

- [server/ats/extraction/ashby.ts](../../server/ats/extraction/ashby.ts)
- [server/ats/extraction/bamboohr.ts](../../server/ats/extraction/bamboohr.ts)
- [server/ats/extraction/capgemini.ts](../../server/ats/extraction/capgemini.ts)
- [server/ats/extraction/engine.ts](../../server/ats/extraction/engine.ts)
- [server/ats/extraction/greenhouse.ts](../../server/ats/extraction/greenhouse.ts)
- [server/ats/extraction/lever.ts](../../server/ats/extraction/lever.ts)
- [server/ats/extraction/oracle.ts](../../server/ats/extraction/oracle.ts)
- [server/ats/extraction/recruitee.ts](../../server/ats/extraction/recruitee.ts)
- [server/ats/extraction/service.ts](../../server/ats/extraction/service.ts)
- [server/ats/extraction/smartrecruiters.ts](../../server/ats/extraction/smartrecruiters.ts)
- [server/ats/extraction/successfactors.ts](../../server/ats/extraction/successfactors.ts)
- [server/ats/extraction/teamtailor.ts](../../server/ats/extraction/teamtailor.ts)
- [server/ats/extraction/workable.ts](../../server/ats/extraction/workable.ts)
- [server/ats/tester.ts](../../server/ats/tester.ts)
- [server/imports/worker.ts](../../server/imports/worker.ts)
- [server/jobs/service.ts](../../server/jobs/service.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)
- [tests/qa-phase-4-6.spec.ts](../../tests/qa-phase-4-6.spec.ts)

## Literal SQL and API references





## Validation and errors



Error identifiers: ACCESS_DENIED, HTTP_ERROR, INVALID_CONTENT_TYPE, INVALID_JSON, INVALID_RESPONSE, NETWORK_ERROR, NOT_FOUND, PROVIDER_ERROR, PROVIDER_RATE_LIMIT
