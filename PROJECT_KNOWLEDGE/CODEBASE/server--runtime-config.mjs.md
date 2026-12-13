# server/runtime-config.mjs

Implementation module in server.

Source: [server/runtime-config.mjs](../../server/runtime-config.mjs). Snapshot SHA-256: `bb66609a4604d0b5fbf8e828bc369ce44b20b2b6b7f3613f895116a002b2a0d0`.

## Exports

- `environmentValue`
- `boundedInteger`
- `postgresUrlConfiguration`
- `webConfiguration`
- `operationalLog`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| environmentValue | 3 | `export function environmentValue(env, name)` |
| boundedInteger | 11 | `export function boundedInteger(env, name, fallback, min, max)` |
| postgresUrlConfiguration | 18 | `export function postgresUrlConfiguration( env, name = "DATABASE_URL", guidance = "a private environment or secret file", )` |
| webConfiguration | 39 | `export function webConfiguration(env)` |
| operationalLog | 115 | `export function operationalLog(service, event, fields = {}, level = "info")` |

## Direct dependencies

- `node:fs`

## Importing modules

- [scripts/admin-role.mjs](../../scripts/admin-role.mjs)
- [scripts/migrate.mjs](../../scripts/migrate.mjs)
- [scripts/provision-runtime-logins.mjs](../../scripts/provision-runtime-logins.mjs)
- [scripts/seed-intelligence.mjs](../../scripts/seed-intelligence.mjs)
- [scripts/start-web.mjs](../../scripts/start-web.mjs)
- [scripts/sync-health.mjs](../../scripts/sync-health.mjs)
- [scripts/sync-worker.mjs](../../scripts/sync-worker.mjs)
- [scripts/verify-production-runtime.mjs](../../scripts/verify-production-runtime.mjs)
- [server/web-runtime.mjs](../../server/web-runtime.mjs)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
