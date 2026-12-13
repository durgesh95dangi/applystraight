# src/shared/customer.ts

Implementation module in src/shared.

Source: [src/shared/customer.ts](../../src/shared/customer.ts). Snapshot SHA-256: `71a98291bbaea3abb7c5bf6b53f433b9d0718f739c37730dcdda37a13222a5c0`.

## Exports

- `customerExperienceLevels`
- `CustomerExperienceLevel`
- `customerExperienceLabels`
- `customerWorkplaceTypes`
- `CustomerWorkplaceType`
- `customerWorkplaceDetails`
- `customerEmploymentTypes`
- `CustomerEmploymentType`
- `customerEmploymentLabels`
- `OnboardingStatus`
- `PreferredRoleInput`
- `PreferredRole`
- `PreferredLocationInput`
- `PreferredLocation`
- `CustomerProfile`
- `CustomerPreferences`
- `CustomerOnboardingData`
- `CustomerRoleOption`
- `CustomerLocationOption`
- `CustomerPublicJob`
- `CustomerPublicCompany`
- `CustomerError`
- `sanitizeCustomerRedirect`
- `ProfileUpdateInput`
- `validateProfileUpdate`
- `PreferencesUpdateInput`
- `validatePreferencesUpdate`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| sanitizeCustomerRedirect | 228 | `export function sanitizeCustomerRedirect( target: string \| null \| undefined, fallback = "/home", ): string` |
| cleanOptionalText | 241 | `function cleanOptionalText( value: unknown, maxLength: number, ): string \| null \| undefined` |
| validateProfileUpdate | 265 | `export function validateProfileUpdate(raw: unknown): ProfileUpdateInput` |
| validatePreferencesUpdate | 387 | `export function validatePreferencesUpdate( raw: unknown, allowStep = false, ): PreferencesUpdateInput` |

## Direct dependencies

- [src/shared/normalization.ts](../../src/shared/normalization.ts)

## Importing modules

- [scripts/verify-customer.mjs](../../scripts/verify-customer.mjs)
- [scripts/verify-step15-completion.mjs](../../scripts/verify-step15-completion.mjs)
- [server/customer/companies-directory.ts](../../server/customer/companies-directory.ts)
- [server/customer/job-detail.ts](../../server/customer/job-detail.ts)
- [server/customer/public-service.ts](../../server/customer/public-service.ts)
- [server/customer/repository.ts](../../server/customer/repository.ts)
- [server/customer/search.ts](../../server/customer/search.ts)
- [server/customer/seo.ts](../../server/customer/seo.ts)
- [server/customer/service.ts](../../server/customer/service.ts)
- [server/jobs/management-reports.ts](../../server/jobs/management-reports.ts)
- [src/App.tsx](../../src/App.tsx)
- [src/components/customer/CompanyCard.tsx](../../src/components/customer/CompanyCard.tsx)
- [src/components/customer/CustomerNavigation.tsx](../../src/components/customer/CustomerNavigation.tsx)
- [src/components/customer/Formatting.tsx](../../src/components/customer/Formatting.tsx)
- [src/components/customer/JobCard.tsx](../../src/components/customer/JobCard.tsx)
- [src/customer/CustomerHomePage.tsx](../../src/customer/CustomerHomePage.tsx)
- [src/customer/OnboardingPage.tsx](../../src/customer/OnboardingPage.tsx)
- [src/customer/ProfilePages.tsx](../../src/customer/ProfilePages.tsx)
- [src/lib/customer/session.tsx](../../src/lib/customer/session.tsx)
- [src/shared/customer-completion.ts](../../src/shared/customer-completion.ts)
- [src/shared/jobs-discovery.ts](../../src/shared/jobs-discovery.ts)

## Literal SQL and API references



- `/api/`

## Validation and errors

`sanitizeCustomerRedirect`, `validateProfileUpdate`, `validatePreferencesUpdate`

Error identifiers: INVALID_INPUT, VALIDATION_FAILED
