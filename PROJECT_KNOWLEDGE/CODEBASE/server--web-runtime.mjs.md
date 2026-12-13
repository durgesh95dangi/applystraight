# server/web-runtime.mjs

Implementation module in server.

Source: [server/web-runtime.mjs](../../server/web-runtime.mjs). Snapshot SHA-256: `bc1e79461beeaf8608154e0c20abfb2018ff68b5d456fdd45a2b67f19e7dba77`.

## Exports

- `startWebRuntime`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| startWebRuntime | 30 | `export async function startWebRuntime({ env = process.env, sendMail, dist = resolve("dist"), log = operationalLog, } = {})` |
| document | 94 | `` |
| clientAddress | 109 | `async function clientAddress(incoming)` |
| handle | 137 | `async function handle(request)` |
| pull | 245 | `async pull(controller)` |
| cancel | 256 | `cancel(reason)` |
| close | 318 | `async close()` |

## Direct dependencies

- `node:http`
- `node:fs/promises`
- `node:path`
- `node:crypto`
- `node:stream`
- `node:stream/promises`
- `node:dns/promises`
- `node:net`
- `pg`
- [server/auth.ts](../../server/auth.ts)
- [server/security.ts](../../server/security.ts)
- [server/customer/seo.ts](../../server/customer/seo.ts)
- [server/runtime-config.mjs](../../server/runtime-config.mjs)

## Importing modules

- [scripts/start-web.mjs](../../scripts/start-web.mjs)
- [scripts/verify-production-runtime.mjs](../../scripts/verify-production-runtime.mjs)

## Literal SQL and API references



- `/api/`

## Validation and errors



Error identifiers: REQUEST_FAILED
