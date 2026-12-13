# tests/job-management.spec.ts

Executable regression specification or fixture.

Source: [tests/job-management.spec.ts](../../tests/job-management.spec.ts). Snapshot SHA-256: `e3d5f8b2077d9b12f6cf797032fe767797aacfd1665318b05f11fff8e06b8c84`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| account | 30 | `async function account(context: BrowserContext, role = "admin")` |
| setup | 53 | `async function setup(context: BrowserContext)` |
| post | 62 | `request: APIRequestContext, path: string, data: unknown` |
| manual | 64 | `company: string, title = "Software Engineer " + randomUUID()` |
| create | 81 | `async function create(request: APIRequestContext, body: unknown)` |
| action | 86 | `async function action( request: APIRequestContext, detail: any, operation: string, extra: Record&lt;string, unknown> = {}, )` |
| board | 100 | `async function board(request: APIRequestContext, company: string)` |
| list | 578 | `extra: Record&lt;string, string>` |
| confirm | 790 | `async function confirm(name: string, why: string)` |
| confirm | 888 | `async function confirm(name: string)` |

## Direct dependencies

- [tests/qa-env.ts](../../tests/qa-env.ts)
- [tests/helpers/select.ts](../../tests/helpers/select.ts)
- `@playwright/test`
- `node:crypto`
- `pg`
- [server/jobs/service.ts](../../server/jobs/service.ts)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.rateLimit`
- `directapply_auth.user`
- `public.job_activity_logs`
- `public.jobs`

- `/api/admin/boards`
- `/api/admin/boards/`
- `/api/admin/companies`
- `/api/admin/companies/`
- `/api/admin/dashboard`
- `/api/admin/jobs`
- `/api/admin/jobs/`
- `/api/admin/jobs/bulk`
- `/api/admin/jobs/duplicates`
- `/api/admin/jobs/duplicates/`
- `/api/admin/jobs/duplicates?company_id=`
- `/api/admin/jobs/statistics?company_id=`
- `/api/admin/jobs?`
- `/api/admin/jobs?company_id=`
- `/api/admin/normalization/configuration`
- `/api/auth/sign-in/email`
- `/api/auth/sign-up/email`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
