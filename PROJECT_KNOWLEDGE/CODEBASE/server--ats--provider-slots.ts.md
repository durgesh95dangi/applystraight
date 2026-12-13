# server/ats/provider-slots.ts

Implementation module in server/ats.

Source: [server/ats/provider-slots.ts](../../server/ats/provider-slots.ts). Snapshot SHA-256: `747d77783eab695df7229ded1cefadd30f58d4f966acf795a41a41e781b82515`.

## Exports

- `withProviderSlot`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| withProviderSlot | 4 | `export async function withProviderSlot&lt;T>( pool: Pool, provider: string, limit: number, operation: () => Promise&lt;T>, )` |

## Direct dependencies

- `pg`
- [server/pg-client.ts](../../server/pg-client.ts)

## Importing modules

- [server/imports/worker.ts](../../server/imports/worker.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
