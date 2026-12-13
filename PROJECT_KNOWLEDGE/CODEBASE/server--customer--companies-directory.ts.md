# server/customer/companies-directory.ts

Company directory and company profiles.

Source: [server/customer/companies-directory.ts](../../server/customer/companies-directory.ts). Snapshot SHA-256: `2ec9c566c7f55b175487dba246e4ce2cace670fdf7ad01dd230fb0766a730ca9`.

## Exports

- `listPublicCompanies`
- `getPublicCompanyProfile`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| encodeCompanyCursor | 21 | `function encodeCompanyCursor(payload: CompanyCursor): string` |
| decodeCompanyCursor | 25 | `function decodeCompanyCursor( raw: string \| null, expectedSort: CompanyDirectoryFilters["sort"], ): CompanyCursor \| null` |
| toDirectoryItem | 54 | `function toDirectoryItem( row: Record&lt;string, any>, ): CustomerCompanyDirectoryItem` |
| getCompanyDirectoryFacets | 82 | `async function getCompanyDirectoryFacets( pool: Pool, ): Promise&lt;CustomerCompanyDirectoryResponse["facets"]>` |
| listPublicCompanies | 137 | `export async function listPublicCompanies( pool: Pool, filters: CompanyDirectoryFilters, ): Promise&lt;CustomerCompanyDirectoryResponse>` |
| bind | 143 | `val: unknown` |
| getPublicCompanyProfile | 296 | `export async function getPublicCompanyProfile( pool: Pool, slugOrId: string, ): Promise&lt;CustomerCompanyProfile>` |

## Direct dependencies

- `pg`
- [src/shared/customer.ts](../../src/shared/customer.ts)
- [src/shared/customer-completion.ts](../../src/shared/customer-completion.ts)
- [server/customer/cache.ts](../../server/customer/cache.ts)
- [server/customer/eligibility.ts](../../server/customer/eligibility.ts)

## Importing modules

- [scripts/verify-step15-completion.mjs](../../scripts/verify-step15-completion.mjs)
- [server/customer/public-service.ts](../../server/customer/public-service.ts)
- [server/customer/seo.ts](../../server/customer/seo.ts)

## Literal SQL and API references

- `public.companies`
- `public.job_effective_values`
- `public.jobs`



## Validation and errors



Error identifiers: COMPANY_NOT_FOUND, INVALID_CURSOR
