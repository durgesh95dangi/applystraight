# src/components/customer/Formatting.tsx

Implementation module in src/components/customer.

Source: [src/components/customer/Formatting.tsx](../../src/components/customer/Formatting.tsx). Snapshot SHA-256: `2cf9f8f6961227bb91725319df9422c57f46b9bdcde761e5658c83ff350ca4ee`.

## Exports

- `formatEnumLabel`
- `safeExternalUrl`
- `formatSingleLocation`
- `formatJobLocationHeadline`
- `formatJobCardLocation`
- `formatSalaryRange`
- `formatRelativeTime`
- `formatRoleMeta`
- `formatLastCheckedLabel`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| formatEnumLabel | 4 | `export function formatEnumLabel(value: string): string \| null` |
| safeExternalUrl | 11 | `export function safeExternalUrl(raw: string \| null \| undefined): string \| null` |
| formatSingleLocation | 23 | `export function formatSingleLocation( loc: CustomerPublicJob["locations"][number], ): string` |
| formatJobLocationHeadline | 32 | `export function formatJobLocationHeadline( job: Pick&lt; CustomerJobCardItem, "locations" \| "workplace_type" \| "remote_label" >, ): string` |
| formatJobCardLocation | 63 | `export function formatJobCardLocation( locations: CustomerPublicJob["locations"], ): string` |
| formatSalaryRange | 80 | `export function formatSalaryRange( salary: CustomerPublicJob["salary_ranges"][number], verbosePeriod = false, ): string \| null` |
| formatRelativeTime | 107 | `export function formatRelativeTime( isoString: string \| null \| undefined, ): string` |
| formatRoleMeta | 125 | `export function formatRoleMeta( categoryName: string, roleFamily: string, ): string` |
| formatLastCheckedLabel | 136 | `export function formatLastCheckedLabel(isoString: string): string` |

## Direct dependencies

- [src/shared/customer.ts](../../src/shared/customer.ts)
- [src/shared/jobs-discovery.ts](../../src/shared/jobs-discovery.ts)

## Importing modules

- [src/components/customer/JobCard.tsx](../../src/components/customer/JobCard.tsx)
- [src/customer/CompaniesPages.tsx](../../src/customer/CompaniesPages.tsx)
- [src/customer/JobDetailPage.tsx](../../src/customer/JobDetailPage.tsx)
- [src/customer/OnboardingPage.tsx](../../src/customer/OnboardingPage.tsx)
- [src/customer/ProfilePages.tsx](../../src/customer/ProfilePages.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
