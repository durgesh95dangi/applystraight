# scripts/final-qa-restart.mjs

Operator, development or verification entry point; read side effects before execution.

Source: [scripts/final-qa-restart.mjs](../../scripts/final-qa-restart.mjs). Snapshot SHA-256: `110b526818ecc95f8b43653bef4300a9c0f3a91226f762371d99e0f7c6f1126b`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| wait | 16 | `ms` |
| snapshot | 17 | `async function snapshot(database)` |
| stop | 55 | `function stop(pid, expected)` |
| start | 75 | `function start(file, args, root, extra = {})` |
| healthy | 90 | `async function healthy(url)` |
| boot | 106 | `async function boot()` |

## Direct dependencies

- `node:assert/strict`
- `node:crypto`
- `node:fs/promises`
- `node:path`
- `node:child_process`
- `pg`

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references



- `/api/auth/ok`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
