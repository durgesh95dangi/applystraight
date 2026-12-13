# server/customer/public-service.ts

Implementation module in server/customer.

Source: [server/customer/public-service.ts](../../server/customer/public-service.ts). Snapshot SHA-256: `a4ff60961859434d4bc03a912695d600116ee32201564a13b1242f1b3717b547`.

## Exports

- `createPublicJobsService`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| createPublicJobsService | 27 | `export function createPublicJobsService( pool: Pool, options?: { resolveOptionalUser?: ( request: Request, ) => Promise&lt;AuthenticatedUser \| null>; checkOrigin?: (request: Request) => Promise&lt;void>; analyticsSalt?: string; }, )` |
| checkRateLimit | 37 | `async function checkRateLimit( key: string, maxPerWindow: number, windowMs: number, message: string, )` |
| clientIp | 69 | `function clientIp(request: Request)` |

## Direct dependencies

- `pg`
- [server/authorization.ts](../../server/authorization.ts)
- [server/input.ts](../../server/input.ts)
- [src/shared/customer.ts](../../src/shared/customer.ts)
- [src/shared/customer-completion.ts](../../src/shared/customer-completion.ts)
- [src/shared/jobs-discovery.ts](../../src/shared/jobs-discovery.ts)
- [server/customer/companies-directory.ts](../../server/customer/companies-directory.ts)
- [server/customer/job-detail.ts](../../server/customer/job-detail.ts)
- [server/customer/search.ts](../../server/customer/search.ts)

## Importing modules

- [scripts/verify-step14-search.mjs](../../scripts/verify-step14-search.mjs)
- [scripts/verify-step15-completion.mjs](../../scripts/verify-step15-completion.mjs)
- [server/auth.ts](../../server/auth.ts)

## Literal SQL and API references

- `directapply_auth.rateLimit`

- `/api/companies`
- `/api/jobs`
- `/api/jobs/filters`
- `/api/jobs/recent`
- `/api/jobs/suggestions`

## Validation and errors



Error identifiers: INVALID_QUERY, RATE_LIMITED
