# tests/customer-discovery.spec.ts

Executable regression specification or fixture.

Source: [tests/customer-discovery.spec.ts](../../tests/customer-discovery.spec.ts). Snapshot SHA-256: `b4e2a908535543271f4155369a3cfb8ece818433147c029a152122c4a1af9599`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| createAccountAndSignIn | 26 | `async function createAccountAndSignIn( context: BrowserContext, role: "admin" \| "user", displayName: string, )` |
| adminCreateCompany | 51 | `async function adminCreateCompany(context: BrowserContext, name: string)` |
| adminCreateAndPublishJob | 67 | `async function adminCreateAndPublishJob( context: BrowserContext, params: { companyId: string; title: string; locationRaw: string; workplaceType: "remote" \| "hybrid" \| "onsite"; remoteEligibility?: \| "worldwide" \| "country_restricted" \| "region_restricted" \| "location_restricted" \| "unknown"; remoteCountries?: string[]; remoteRegions?: string[]; employmentType?: "full_time" \| "contract" \| "part_time" \| "internship"; seniorityLevel?: "entry" \| "mid" \| "senior" \| "lead"; normalizedRoleId?: string; jobCategoryId?: string; publish?: boolean; }, )` |
| resetDatasetToSeededTaxonomy | 137 | `async function resetDatasetToSeededTaxonomy()` |

## Direct dependencies

- [tests/qa-env.ts](../../tests/qa-env.ts)
- `@playwright/test`
- `node:crypto`
- `pg`
- [src/shared/jobs-discovery.ts](../../src/shared/jobs-discovery.ts)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.daily_job_window_start`
- `directapply_auth.prune_expired_jobs`
- `directapply_auth.rateLimit`
- `directapply_auth.user`
- `public.job_roles`
- `public.jobs`

- `/api/admin/companies`
- `/api/admin/intelligence/matching`
- `/api/admin/jobs`
- `/api/auth/sign-in/email`
- `/api/auth/sign-up/email`
- `/api/customer/onboarding/complete`
- `/api/customer/preferences`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
