# server/admin/repository.ts

Implementation module in server/admin.

Source: [server/admin/repository.ts](../../server/admin/repository.ts). Snapshot SHA-256: `0cb197ceb2575e8e22789397bc150666d241854422a82eea2db5cb33e603bc1f`.

## Exports

- `createAdministration`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| createAdministration | 12 | `export function createAdministration(pool: Pool)` |
| settings | 13 | `async function settings()` |
| saveSettings | 17 | `async function saveSettings(actor: string, raw: unknown)` |
| users | 66 | `async function users(params: URLSearchParams)` |
| bind | 70 | `v: unknown` |
| user | 125 | `async function user(id: string)` |
| userAction | 137 | `async function userAction(actor: string, id: string, raw: unknown)` |
| audit | 211 | `async function audit(params: URLSearchParams)` |
| bind | 215 | `v: unknown` |
| bulk | 278 | `async function bulk(actor: string, raw: unknown)` |
| exportData | 368 | `async function exportData(actor: string, kind: string, ids: string[] = [])` |

## Direct dependencies

- `pg`
- [src/shared/companies.ts](../../src/shared/companies.ts)
- [src/shared/admin.ts](../../src/shared/admin.ts)
- [server/imports/repository.ts](../../server/imports/repository.ts)
- [server/companies/repository.ts](../../server/companies/repository.ts)
- [server/imports/csv.ts](../../server/imports/csv.ts)

## Importing modules

- [scripts/verify-admin-completion.mjs](../../scripts/verify-admin-completion.mjs)
- [server/admin/service.ts](../../server/admin/service.ts)

## Literal SQL and API references

- `directapply_auth.admin_audit_events`
- `directapply_auth.session`
- `directapply_auth.user`
- `public.admin_settings`
- `public.companies`
- `public.company_boards`
- `public.job_effective_values`
- `public.jobs`
- `public.sync_runs`



## Validation and errors



Error identifiers: ACTION_FAILED, BOARD_LIMIT, CONFIRM_REQUIRED, INVALID_ACTION, INVALID_DATE, INVALID_EXPORT, INVALID_FILTER, INVALID_ROLE, INVALID_SEARCH, INVALID_SELECTION, INVALID_STATUS, INVALID_THRESHOLDS, USER_NOT_FOUND, VERSION_CONFLICT
