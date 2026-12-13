# server/ats/extraction/ashby.ts

Implementation module in server/ats/extraction.

Source: [server/ats/extraction/ashby.ts](../../server/ats/extraction/ashby.ts). Snapshot SHA-256: `681514244c70597efbaaeeb8440787b4be28042c5ec97ffbb24a88c0cb644ffe`.

## Exports

- `ashbyIdentity`
- `ashby`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| ashbyIdentity | 13 | `export function ashbyIdentity(value: unknown, board: BoardSource)` |
| identity | 44 | `identity(value, board)` |
| readEnvelope | 57 | `readEnvelope(value, http)` |
| map | 69 | `map(value, board, at)` |
| location | 89 | `function location(name: unknown, address: unknown)` |
| components | 200 | `function components(values: unknown, location: string \| null)` |

## Direct dependencies

- [server/ats/http.ts](../../server/ats/http.ts)
- [server/normalization/values.ts](../../server/normalization/values.ts)
- [server/ats/extraction/types.ts](../../server/ats/extraction/types.ts)
- [server/ats/extraction/mapping.ts](../../server/ats/extraction/mapping.ts)

## Importing modules

- [server/ats/extraction/engine.ts](../../server/ats/extraction/engine.ts)
- [tests/providers.spec.ts](../../tests/providers.spec.ts)

## Literal SQL and API references





## Validation and errors



Error identifiers: INVALID_RESPONSE
