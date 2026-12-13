# tests/fixtures/providers.ts

Executable regression specification or fixture.

Source: [tests/fixtures/providers.ts](../../tests/fixtures/providers.ts). Snapshot SHA-256: `35fd36023a789fa9a05c9e57016edd9242e86fbbde38877dd82fcd3f4625e368`.

## Exports

- `currentFixturePublication`
- `postingId`
- `leverPosting`
- `ashbyPosting`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| currentFixturePublication | 2 | `export function currentFixturePublication(now = Date.now())` |
| postingId | 9 | `index: number` |
| leverPosting | 11 | `export function leverPosting( index = 1, site = "preview-providers-lever", extra: Record&lt;string, unknown> = {}, )` |
| ashbyPosting | 56 | `export function ashbyPosting( index = 1, site = "preview-providers-ashby", extra: Record&lt;string, unknown> = {}, )` |

## Direct dependencies



## Importing modules

- [scripts/dev.mjs](../../scripts/dev.mjs)
- [scripts/sync-crash-fixture.mjs](../../scripts/sync-crash-fixture.mjs)
- [scripts/test-worker.mjs](../../scripts/test-worker.mjs)
- [scripts/verify-admin-completion.mjs](../../scripts/verify-admin-completion.mjs)
- [scripts/verify-providers.mjs](../../scripts/verify-providers.mjs)
- [scripts/verify-sync-edges.mjs](../../scripts/verify-sync-edges.mjs)
- [scripts/verify-sync.mjs](../../scripts/verify-sync.mjs)
- [tests/admin-completion.spec.ts](../../tests/admin-completion.spec.ts)
- [tests/ingestion.spec.ts](../../tests/ingestion.spec.ts)
- [tests/providers.spec.ts](../../tests/providers.spec.ts)
- [tests/synchronization.spec.ts](../../tests/synchronization.spec.ts)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
