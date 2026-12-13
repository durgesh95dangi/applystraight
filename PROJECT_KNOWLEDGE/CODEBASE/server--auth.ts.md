# server/auth.ts

Registration, verification and password/session flows.

Source: [server/auth.ts](../../server/auth.ts). Snapshot SHA-256: `2cdefe9ecda8e56b4763902f6d60a0010d7b0589ade09a590693ae048fb5da75`.

## Exports

- `AuthMail`
- `SendMail`
- `createApi`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| createApi | 40 | `export function createApi( pool: Pool, origin: string, secret: string, sendMail: SendMail, serveAdminDocument: (request: Request) => Promise&lt;Response> = async () => new Response("Not found", { status: 404 }), atsFetch?: AtsFetch, )` |
| checkOrigin | 169 | `async function checkOrigin(request: Request)` |
| route | 248 | `async function route(request: Request)` |
| handle | 398 | `async function handle(request: Request): Promise&lt;Response>` |

## Direct dependencies

- `better-auth`
- `better-auth/api`
- `better-auth/plugins`
- `better-auth/plugins/admin/access`
- `kysely`
- `pg`
- [server/authorization.ts](../../server/authorization.ts)
- [server/sync/service.ts](../../server/sync/service.ts)
- [server/admin/service.ts](../../server/admin/service.ts)
- [server/companies.ts](../../server/companies.ts)
- [src/shared/companies.ts](../../src/shared/companies.ts)
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [server/ats/service.ts](../../server/ats/service.ts)
- [server/normalization/service.ts](../../server/normalization/service.ts)
- [server/intelligence/service.ts](../../server/intelligence/service.ts)
- [server/customer/service.ts](../../server/customer/service.ts)
- [server/customer/public-service.ts](../../server/customer/public-service.ts)
- [server/customer/cache.ts](../../server/customer/cache.ts)
- [server/customer/seo.ts](../../server/customer/seo.ts)
- [server/jobs/service.ts](../../server/jobs/service.ts)
- [src/shared/jobs.ts](../../src/shared/jobs.ts)
- [server/jobs/management-service.ts](../../server/jobs/management-service.ts)
- [src/shared/normalization.ts](../../src/shared/normalization.ts)
- [server/ats/tester.ts](../../server/ats/tester.ts)
- [server/security.ts](../../server/security.ts)

## Importing modules

- [scripts/dev.mjs](../../scripts/dev.mjs)
- [scripts/qa-persistence.mjs](../../scripts/qa-persistence.mjs)
- [server/web-runtime.mjs](../../server/web-runtime.mjs)
- [server/worker.ts](../../server/worker.ts)
- [tests/admin.spec.ts](../../tests/admin.spec.ts)
- [tests/ats.spec.ts](../../tests/ats.spec.ts)
- [tests/companies.spec.ts](../../tests/companies.spec.ts)
- [tests/qa-phase-4-6.spec.ts](../../tests/qa-phase-4-6.spec.ts)
- [tests/qa-security.spec.ts](../../tests/qa-security.spec.ts)

## Literal SQL and API references

- `public.profiles`

- `/api/admin`
- `/api/admin/`
- `/api/admin/ats/`
- `/api/admin/audit-logs`
- `/api/admin/boards`
- `/api/admin/boards/`
- `/api/admin/companies`
- `/api/admin/companies/`
- `/api/admin/companies/bulk`
- `/api/admin/company-imports`
- `/api/admin/dashboard`
- `/api/admin/exports/`
- `/api/admin/ingestion/`
- `/api/admin/ingestions`
- `/api/admin/ingestions/`
- `/api/admin/intelligence`
- `/api/admin/intelligence/`
- `/api/admin/jobs`
- `/api/admin/jobs/`
- `/api/admin/monitoring`
- `/api/admin/normalization`
- `/api/admin/normalization/`
- `/api/admin/session`
- `/api/admin/settings`
- `/api/admin/sync`
- `/api/admin/sync/`
- `/api/admin/users`
- `/api/auth/`
- `/api/auth/admin`
- `/api/auth/admin/`
- `/api/auth/sign-in/email`
- `/api/auth/sign-out`
- `/api/companies`
- `/api/companies/`
- `/api/customer`
- `/api/customer/`
- `/api/jobs`
- `/api/jobs/`
- `/api/profile`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
