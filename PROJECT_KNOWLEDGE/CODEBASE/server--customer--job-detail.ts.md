# server/customer/job-detail.ts

Public job detail and employer application links.

Source: [server/customer/job-detail.ts](../../server/customer/job-detail.ts). Snapshot SHA-256: `9e70763169f3670e0c1f56293112e6c7bc985e469ba1a7c299833606f5b42ed5`.

## Exports

- `getPublicJobDetail`
- `recordJobApplyClick`
- `deriveAnonymousKey`
- `submitCustomerJobReport`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| getPublicJobDetail | 62 | `export async function getPublicJobDetail( pool: Pool, idOrSlug: string, ): Promise&lt;CustomerJobDetailResponse>` |
| recordJobApplyClick | 386 | `export async function recordJobApplyClick( pool: Pool, params: { jobIdOrSlug: string; userId: string \| null; sourceContext: ApplicationSourceContext; sessionKey: string \| null; }, ): Promise&lt;{ recorded: boolean; apply_url: string }>` |
| deriveAnonymousKey | 444 | `export function deriveAnonymousKey(ip: string, scope: string): string` |
| submitCustomerJobReport | 452 | `export async function submitCustomerJobReport( pool: Pool, params: { jobIdOrSlug: string; userId: string \| null; reporterKey: string \| null; reason: JobReportReason; description: string \| null; }, ): Promise&lt;{ id: string; status: "pending" }>` |

## Direct dependencies

- `node:crypto`
- `pg`
- [src/shared/customer.ts](../../src/shared/customer.ts)
- [src/shared/customer-completion.ts](../../src/shared/customer-completion.ts)
- [src/shared/jobs-discovery.ts](../../src/shared/jobs-discovery.ts)
- [server/customer/cache.ts](../../server/customer/cache.ts)
- [server/customer/eligibility.ts](../../server/customer/eligibility.ts)

## Importing modules

- [scripts/verify-step15-completion.mjs](../../scripts/verify-step15-completion.mjs)
- [server/customer/public-service.ts](../../server/customer/public-service.ts)
- [server/customer/seo.ts](../../server/customer/seo.ts)

## Literal SQL and API references

- `public.companies`
- `public.job_application_clicks`
- `public.job_categories`
- `public.job_effective_locations`
- `public.job_effective_values`
- `public.job_reports`
- `public.job_roles`
- `public.jobs`



## Validation and errors



Error identifiers: JOB_NOT_FOUND
