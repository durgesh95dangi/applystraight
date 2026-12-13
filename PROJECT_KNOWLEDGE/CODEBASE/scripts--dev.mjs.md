# scripts/dev.mjs

Operator, development or verification entry point; read side effects before execution.

Source: [scripts/dev.mjs](../../scripts/dev.mjs). Snapshot SHA-256: `9cdc67bfdd6a66c18f4a6cea52fcb36d6c030452273a2d5411666b49d69d1ca9`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| qaPort | 30 | `function qaPort(name, fallback)` |
| random | 68 | `` |
| onIdleDatabaseError | 105 | `` |
| configureServer | 306 | `configureServer(server)` |
| stop | 359 | `async function stop()` |

## Direct dependencies

- `node:crypto`
- [tests/fixtures/providers.ts](../../tests/fixtures/providers.ts)
- `node:fs`
- `node:fs/promises`
- `node:os`
- `node:path`
- `vite`
- `embedded-postgres`
- `pg`
- `better-auth/node`
- [server/auth.ts](../../server/auth.ts)
- [server/customer/seo.ts](../../server/customer/seo.ts)
- [server/security.ts](../../server/security.ts)
- [scripts/migrate.mjs](../../scripts/migrate.mjs)
- [scripts/local-mail.mjs](../../scripts/local-mail.mjs)
- [scripts/qa-live-fetch.mjs](../../scripts/qa-live-fetch.mjs)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references



- `/api/`
- `/api/admin/`
- `/api/customer/`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
