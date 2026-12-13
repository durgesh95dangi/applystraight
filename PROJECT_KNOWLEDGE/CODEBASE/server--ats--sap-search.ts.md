# server/ats/sap-search.ts

Implementation module in server/ats.

Source: [server/ats/sap-search.ts](../../server/ats/sap-search.ts). Snapshot SHA-256: `d04400aec7c86291aa0cc546d27981e865825e1e6c98f7c4f68c9d08df823d88`.

## Exports

- `sapRequest`
- `parseSapPage`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| sapRequest | 4 | `export function sapRequest(url: URL)` |
| parseSapPage | 44 | `export function parseSapPage( body: string, url: URL, html: boolean, offset: number, )` |
| field | 111 | `c: string` |

## Direct dependencies

- `htmlparser2`
- [src/shared/sap-boards.ts](../../src/shared/sap-boards.ts)

## Importing modules

- [server/ats/http.ts](../../server/ats/http.ts)

## Literal SQL and API references





## Validation and errors

`parseSapPage`

Error identifiers: See delegated service/error types; no literal codes discovered.
