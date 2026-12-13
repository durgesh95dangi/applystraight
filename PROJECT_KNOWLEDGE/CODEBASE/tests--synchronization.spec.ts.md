# tests/synchronization.spec.ts

Executable regression specification or fixture.

Source: [tests/synchronization.spec.ts](../../tests/synchronization.spec.ts). Snapshot SHA-256: `acd2d48b80be2c3192985ccce39766bde8dad1c0c6803e5c7ba866c8acb9cf74`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| account | 329 | `async function account(context: BrowserContext, role = "admin")` |
| board | 352 | `async function board( actor: string, companyId?: string, provider: "lever" \| "greenhouse" = "lever", )` |
| patch | 585 | `data: unknown` |

## Direct dependencies

- [tests/qa-env.ts](../../tests/qa-env.ts)
- `@playwright/test`
- `node:crypto`
- `pg`
- [server/companies/repository.ts](../../server/companies/repository.ts)
- [server/ats/repository.ts](../../server/ats/repository.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)
- [tests/fixtures/providers.ts](../../tests/fixtures/providers.ts)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.next_company_sync`
- `directapply_auth.rateLimit`
- `directapply_auth.security_audit_log`
- `directapply_auth.user`
- `public.companies`
- `public.company_sync_schedules`
- `public.jobs`
- `public.sync_board_settings`
- `public.sync_runs`

- `/api/admin/boards/`
- `/api/admin/companies`
- `/api/admin/companies/`
- `/api/admin/companies/bulk`
- `/api/admin/sync`
- `/api/admin/sync/`
- `/api/admin/sync/settings`
- `/api/admin/sync?from=2026-02-30`
- `/api/admin/sync?priority=999`
- `/api/admin/sync?tab=History`
- `/api/auth/sign-in/email`
- `/api/auth/sign-up/email`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
