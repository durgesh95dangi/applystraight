# tests/ats.spec.ts

Executable regression specification or fixture.

Source: [tests/ats.spec.ts](../../tests/ats.spec.ts). Snapshot SHA-256: `f0e113259379d78722ccfae33891b6344ca8ba8d1698e540f77d40fc15102775`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| list | 151 | `query: string` |
| testSaved | 216 | `` |
| account | 282 | `async function account(context: BrowserContext, role = "admin")` |
| company | 305 | `async function company(request: APIRequestContext)` |
| input | 320 | `function input( company_id: string, provider: Provider = "greenhouse", identifier = 'qa-${randomUUID()}', ): BoardInput` |
| create | 335 | `async function create( request: APIRequestContext, data: BoardInput, receipt?: string, )` |
| preview | 347 | `async function preview(request: APIRequestContext, data: BoardInput)` |
| requestRun | 368 | `id: string, version: number, extra = {}` |
| start | 870 | `start(controller)` |
| start | 901 | `start()` |

## Direct dependencies

- [tests/qa-env.ts](../../tests/qa-env.ts)
- [tests/helpers/select.ts](../../tests/helpers/select.ts)
- `@playwright/test`
- `node:crypto`
- `pg`
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [server/ats/tester.ts](../../server/ats/tester.ts)
- [server/ats/receipt.ts](../../server/ats/receipt.ts)
- [server/ats/repository.ts](../../server/ats/repository.ts)
- [server/auth.ts](../../server/auth.ts)
- `node:fs/promises`
- `node:child_process`
- `node:util`

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.rateLimit`
- `directapply_auth.schema_migrations`
- `directapply_auth.security_audit_log`
- `directapply_auth.user`
- `public.companies`
- `public.company_boards`
- `public.jobs`

- `/api/admin/ats/test`
- `/api/admin/boards`
- `/api/admin/boards/`
- `/api/admin/boards/not-valid`
- `/api/admin/boards?page_size=9999`
- `/api/admin/companies`
- `/api/admin/companies/`
- `/api/admin/dashboard`
- `/api/auth/sign-in/email`
- `/api/auth/sign-up/email`

## Validation and errors



Error identifiers: ACCESS_DENIED, INVALID_CONTENT_TYPE, INVALID_JSON, INVALID_RESPONSE, NETWORK_ERROR, NOT_FOUND, PROVIDER_ERROR, PROVIDER_RATE_LIMIT, TEST_CONCURRENCY_LIMIT
