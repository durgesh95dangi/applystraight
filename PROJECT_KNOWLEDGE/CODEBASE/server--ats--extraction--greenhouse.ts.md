# server/ats/extraction/greenhouse.ts

Implementation module in server/ats/extraction.

Source: [server/ats/extraction/greenhouse.ts](../../server/ats/extraction/greenhouse.ts). Snapshot SHA-256: `1dcc3b970da6fcc3983a9e62473a1fb4c4edd5ed81919a0969e6f48bfc5a4365`.

## Exports

- `greenhouse`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| object | 4 | `function object(value: unknown): value is SourceObject` |
| identifier | 7 | `function identifier(value: unknown)` |
| date | 14 | `function date(value: unknown)` |
| sourceLink | 31 | `function sourceLink(value: unknown)` |
| decode | 54 | `function decode(text: string)` |
| descriptionText | 70 | `function descriptionText(html: string)` |
| readEnvelope | 100 | `readEnvelope(value, http)` |
| map | 117 | `map(value, board, extractedAt)` |
| optional | 124 | `function optional&lt;T>(field: string, parse: (input: unknown) => T \| null)` |
| string | 130 | `v: unknown` |
| list | 131 | `function list(field: string, validator: (o: SourceObject) => boolean)` |

## Direct dependencies

- [server/ats/http.ts](../../server/ats/http.ts)
- [server/ats/extraction/types.ts](../../server/ats/extraction/types.ts)

## Importing modules

- [scripts/qa-ats.mjs](../../scripts/qa-ats.mjs)
- [server/ats/extraction/engine.ts](../../server/ats/extraction/engine.ts)

## Literal SQL and API references





## Validation and errors



Error identifiers: INVALID_RESPONSE
