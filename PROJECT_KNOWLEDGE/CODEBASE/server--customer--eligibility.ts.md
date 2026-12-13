# server/customer/eligibility.ts

Implementation module in server/customer.

Source: [server/customer/eligibility.ts](../../server/customer/eligibility.ts). Snapshot SHA-256: `b0a94b0d98bd0b3fc58d2e42f186ff3d76092dcfcab54e9b73b34320780f421a`.

## Exports

- `countryNameFromCode`
- `CUSTOMER_ELIGIBLE_SQL`
- `validateSafeApplyUrl`
- `formatRemoteLabel`
- `mapRowToCustomerJobCard`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| countryNameFromCode | 14 | `export function countryNameFromCode(code: string): string` |
| validateSafeApplyUrl | 37 | `export function validateSafeApplyUrl(raw: unknown): string \| null` |
| formatRemoteLabel | 52 | `export function formatRemoteLabel(params: { workplace_type: string; remote_eligibility: string; remote_eligible_countries: string[]; remote_eligible_regions: string[]; }): string \| null` |
| mapRowToCustomerJobCard | 83 | `export function mapRowToCustomerJobCard( row: Record&lt;string, any>, ): CustomerJobCardItem` |

## Direct dependencies

- `i18n-iso-countries/langs/en.json`
- [src/shared/customer-completion.ts](../../src/shared/customer-completion.ts)
- [src/shared/jobs-discovery.ts](../../src/shared/jobs-discovery.ts)

## Importing modules

- [server/customer/companies-directory.ts](../../server/customer/companies-directory.ts)
- [server/customer/job-detail.ts](../../server/customer/job-detail.ts)
- [server/customer/matching.ts](../../server/customer/matching.ts)
- [server/customer/search.ts](../../server/customer/search.ts)
- [server/customer/seo.ts](../../server/customer/seo.ts)

## Literal SQL and API references

- `public.job_review_issues`



## Validation and errors

`validateSafeApplyUrl`

Error identifiers: See delegated service/error types; no literal codes discovered.
