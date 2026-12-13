# tests/qa-phase-4-6.spec.ts

Executable regression specification or fixture.

Source: [tests/qa-phase-4-6.spec.ts](../../tests/qa-phase-4-6.spec.ts). Snapshot SHA-256: `dbfd47f5823dfbaad7c5fa2b33c0b6fd4ed34e15d72287e2d52275e735451552`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| admin | 25 | `async function admin(context: BrowserContext)` |
| call | 437 | `async function call(path: string, data?: unknown, method = "POST")` |
| verifyBoard | 471 | `async function verifyBoard()` |
| begin | 478 | `function begin()` |
| extract | 579 | `` |
| verify | 584 | `async function verify()` |
| boardPatch | 592 | `async function boardPatch(data: Record&lt;string, unknown>)` |
| companyStatus | 600 | `async function companyStatus(status: string)` |

## Direct dependencies

- [tests/qa-env.ts](../../tests/qa-env.ts)
- `@playwright/test`
- `node:crypto`
- `pg`
- [server/ats/repository.ts](../../server/ats/repository.ts)
- [server/auth.ts](../../server/auth.ts)
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [src/shared/companies.ts](../../src/shared/companies.ts)
- [server/ats/http.ts](../../server/ats/http.ts)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.rateLimit`
- `directapply_auth.user`
- `public.companies`
- `public.company_boards`
- `public.jobs`

- `/api/admin/boards`
- `/api/admin/companies`
- `/api/admin/companies?page=2&page_size=10`
- `/api/admin/companies?page_size=10`
- `/api/admin/companies?q=`
- `/api/admin/dashboard`
- `/api/admin/session`
- `/api/auth/sign-in/email`
- `/api/auth/sign-up/email`

## Validation and errors



Error identifiers: EXTRACTION_CONCURRENCY_LIMIT, EXTRACTION_RATE_LIMIT, STALE_VERSION
