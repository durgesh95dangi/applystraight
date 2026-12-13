# server/ats/career-discovery.ts

Implementation module in server/ats.

Source: [server/ats/career-discovery.ts](../../server/ats/career-discovery.ts). Snapshot SHA-256: `7d4fe1bd134a0fd2e7335a6348e6d309e4e170afe977aa0578d7955309be8d98`.

## Exports

- `inspectCareerContent`
- `inspectEmployerPage`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| inspectCareerContent | 19 | `export function inspectCareerContent( body: string, type: string, page: URL, provider: Provider, ): Inspection` |
| link | 27 | `function link(value: string)` |
| json | 48 | `function json(value: string)` |
| onopentag | 79 | `onopentag(tag, attrs)` |
| ontext | 89 | `ontext(text)` |
| onclosetag | 92 | `onclosetag(tag)` |
| publicPage | 104 | `async function publicPage(url: URL, signal: AbortSignal)` |
| inspectEmployerPage | 171 | `export async function inspectEmployerPage( raw: string, hosts: string[], provider: Provider, )` |

## Direct dependencies

- `node:dns/promises`
- `node:https`
- `htmlparser2`
- `ipaddr.js`
- [src/shared/ats.ts](../../src/shared/ats.ts)

## Importing modules

- [server/ats/service.ts](../../server/ats/service.ts)
- [tests/career-sources.spec.ts](../../tests/career-sources.spec.ts)

## Literal SQL and API references





## Validation and errors



Error identifiers: DISCOVERY_FAILED
