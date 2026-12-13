# server/ats/tester.ts

Implementation module in server/ats.

Source: [server/ats/tester.ts](../../server/ats/tester.ts). Snapshot SHA-256: `19d0efa312e8ef9e8e58346120d4d7cf6180944a42256cf447622b28cc185071`.

## Exports

- `testConnection`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| testConnection | 11 | `export async function testConnection( config: BoardConfig, fetcher: AtsFetch = fetch, options: { timeoutMs?: number; maxBytes?: number } = {}, ): Promise&lt;ConnectionResult>` |

## Direct dependencies

- [src/shared/ats.ts](../../src/shared/ats.ts)
- [server/ats/http.ts](../../server/ats/http.ts)

## Importing modules

- [scripts/qa-ats.mjs](../../scripts/qa-ats.mjs)
- [scripts/verify-providers.mjs](../../scripts/verify-providers.mjs)
- [scripts/verify-sync.mjs](../../scripts/verify-sync.mjs)
- [server/ats/service.ts](../../server/ats/service.ts)
- [server/auth.ts](../../server/auth.ts)
- [server/imports/worker.ts](../../server/imports/worker.ts)
- [tests/ats.spec.ts](../../tests/ats.spec.ts)

## Literal SQL and API references





## Validation and errors



Error identifiers: INVALID_RESPONSE
