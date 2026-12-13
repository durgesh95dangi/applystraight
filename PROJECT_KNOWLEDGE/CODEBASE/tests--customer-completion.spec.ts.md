# tests/customer-completion.spec.ts

Executable regression specification or fixture.

Source: [tests/customer-completion.spec.ts](../../tests/customer-completion.spec.ts). Snapshot SHA-256: `6f238456bce92056df479bf66c4db0d3151d0f4e988d290b967d1614322561cb`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| createAccountAndSignIn | 26 | `async function createAccountAndSignIn( context: BrowserContext, role: "admin" \| "user", displayName: string, )` |
| createVerifiedUnonboardedAccount | 51 | `async function createVerifiedUnonboardedAccount( context: BrowserContext, displayName: string, )` |
| adminCreateCompany | 70 | `async function adminCreateCompany( context: BrowserContext, name: string, opts?: { industry?: string; status?: "active" \| "inactive"; country?: string; size?: string; }, )` |
| adminCreateJob | 100 | `async function adminCreateJob( context: BrowserContext, params: { companyId: string; title: string; locationRaw?: string; workplaceType?: "remote" \| "hybrid" \| "onsite"; remoteEligibility?: "worldwide" \| "country_restricted" \| "region_restricted" \| "unknown"; remoteCountries?: string[]; normalizedRoleId?: string; jobCategoryId?: string; salaryText?: string; publish?: boolean; }, )` |

## Direct dependencies

- [tests/qa-env.ts](../../tests/qa-env.ts)
- `@playwright/test`
- `node:crypto`
- `pg`

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.rateLimit`
- `directapply_auth.user`
- `public.job_reports`
- `public.job_roles`

- `/api/admin/companies`
- `/api/admin/jobs`
- `/api/auth/sign-in/email`
- `/api/auth/sign-up/email`
- `/api/customer/onboarding/complete`

## Validation and errors



Error identifiers: SECRET_JOB_NOTE_DO_NOT_LEAK
