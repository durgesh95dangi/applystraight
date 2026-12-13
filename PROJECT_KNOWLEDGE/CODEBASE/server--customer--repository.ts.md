# server/customer/repository.ts

Customer onboarding, preferences and profile.

Source: [server/customer/repository.ts](../../server/customer/repository.ts). Snapshot SHA-256: `a8f4b1bcd676807f0610648822440ffa985cacb972724fadf31ef4677d2354df`.

## Exports

- `createCustomerRepository`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| createCustomerRepository | 30 | `export function createCustomerRepository(pool: Pool)` |
| withCustomerTx | 31 | `async function withCustomerTx&lt;T>( userId: string, fn: (client: PoolClient) => Promise&lt;T>, ): Promise&lt;T>` |
| ensureRecords | 53 | `async function ensureRecords(client: PoolClient, userId: string)` |
| loadProfile | 66 | `async function loadProfile( client: PoolClient, user: AuthenticatedUser, ): Promise&lt;CustomerProfile>` |
| loadPreferences | 109 | `async function loadPreferences( client: PoolClient, userId: string, ): Promise&lt;CustomerPreferences>` |
| writePreferencesInTx | 169 | `async function writePreferencesInTx( client: PoolClient, userId: string, input: PreferencesUpdateInput, )` |
| getFullState | 295 | `async function getFullState( user: AuthenticatedUser, ): Promise&lt;CustomerOnboardingData>` |
| updateProfile | 304 | `async function updateProfile( user: AuthenticatedUser, input: ProfileUpdateInput, ): Promise&lt;CustomerProfile>` |
| add | 312 | `col: string, val: unknown` |
| updatePreferences | 350 | `async function updatePreferences( user: AuthenticatedUser, input: PreferencesUpdateInput, ): Promise&lt;CustomerPreferences>` |
| saveOnboardingProgress | 360 | `async function saveOnboardingProgress( user: AuthenticatedUser, input: PreferencesUpdateInput, ): Promise&lt;CustomerOnboardingData>` |
| completeOnboarding | 382 | `async function completeOnboarding( user: AuthenticatedUser, input?: PreferencesUpdateInput, ): Promise&lt;CustomerOnboardingData>` |
| searchRoles | 415 | `async function searchRoles( query: string, categoryId?: string, ): Promise&lt;{ categories: { id: string; name: string }[]; roles: CustomerRoleOption[]; }>` |
| searchLocations | 457 | `async function searchLocations( query: string, ): Promise&lt;CustomerLocationOption[]>` |
| getEligibleJobsProjection | 547 | `async function getEligibleJobsProjection( limit = 12, ): Promise&lt;CustomerPublicJob[]>` |
| getEligibleCompaniesProjection | 611 | `async function getEligibleCompaniesProjection( limit = 12, ): Promise&lt;CustomerPublicCompany[]>` |

## Direct dependencies

- `pg`
- `i18n-iso-countries/langs/en.json`
- [server/authorization.ts](../../server/authorization.ts)
- [src/shared/customer.ts](../../src/shared/customer.ts)

## Importing modules

- [scripts/verify-customer.mjs](../../scripts/verify-customer.mjs)
- [scripts/verify-step14-search.mjs](../../scripts/verify-step14-search.mjs)
- [server/customer/matching.ts](../../server/customer/matching.ts)
- [server/customer/service.ts](../../server/customer/service.ts)

## Literal SQL and API references

- `directapply_auth.user`
- `public.companies`
- `public.customer_job_preferences`
- `public.customer_preferred_employment_types`
- `public.customer_preferred_locations`
- `public.customer_preferred_roles`
- `public.customer_preferred_workplace_types`
- `public.customer_profiles`
- `public.job_categories`
- `public.job_effective_locations`
- `public.job_effective_values`
- `public.job_roles`
- `public.jobs`
- `public.role_aliases`



## Validation and errors

`getEligibleJobsProjection`, `getEligibleCompaniesProjection`

Error identifiers: INVALID_ROLE, PROFILE_NOT_FOUND, ROLES_REQUIRED
