# server/pg-client.ts

Implementation module in server.

Source: [server/pg-client.ts](../../server/pg-client.ts). Snapshot SHA-256: `9c64318c8e442f833248802a5f7eec399bc43fc13f85ee1937d943d6ce092b28`.

## Exports

- `guardCheckedOutClient`
- `connectGuarded`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| guardCheckedOutClient | 4 | `export function guardCheckedOutClient(client: PoolClient)` |
| onError | 6 | `error: Error` |
| assertHealthy | 14 | `assertHealthy()` |
| release | 17 | `async release(rollbackOpenTransaction = false)` |
| connectGuarded | 27 | `export async function connectGuarded(pool: Pool)` |

## Direct dependencies

- `pg`

## Importing modules

- [server/ats/provider-slots.ts](../../server/ats/provider-slots.ts)
- [server/ats/repository.ts](../../server/ats/repository.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)

## Literal SQL and API references





## Validation and errors

`guardCheckedOutClient`, `connectGuarded`

Error identifiers: See delegated service/error types; no literal codes discovered.
