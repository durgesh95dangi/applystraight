# src/shared/jobs-discovery.ts

Implementation module in src/shared.

Source: [src/shared/jobs-discovery.ts](../../src/shared/jobs-discovery.ts). Snapshot SHA-256: `33e01d663ee3b10ae406f10fc1d7e02b0aa868919a1450796f488d9bebf8cba1`.

## Exports

- `discoveryWorkplaceValues`
- `DiscoveryWorkplaceFilter`
- `discoveryEmploymentValues`
- `discoveryEmploymentFilterValues`
- `discoverySeniorityValues`
- `discoverySeniorityFilterValues`
- `discoveredWindowValues`
- `DiscoveredWindow`
- `DAILY_JOB_CUTOFF_HOUR`
- `DAILY_JOB_TIMEZONE`
- `getFixedDailyWindow`
- `sortOptionValues`
- `CustomerSortOption`
- `salaryPeriodValues`
- `SalaryPeriodFilter`
- `CustomerJobCardItem`
- `CustomerMatchingWeights`
- `defaultCustomerMatchingWeights`
- `CustomerSearchFilters`
- `CustomerFacetOption`
- `CustomerFilterFacets`
- `CustomerSuggestion`
- `CustomerFeedResponse`
- `CustomerRecommendationsResponse`
- `parseCustomerSearchParams`
- `buildSearchQueryString`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| tzWallParts | 36 | `function tzWallParts(date: Date, timeZone: string)` |
| part | 47 | `type: string` |
| zonedWallTimeToUtc | 59 | `function zonedWallTimeToUtc( year: number, month: number, day: number, hour: number, timeZone: string, ): Date` |
| getFixedDailyWindow | 95 | `export function getFixedDailyWindow( now: Date = new Date(), cutoffHour = DAILY_JOB_CUTOFF_HOUR, timeZone = DAILY_JOB_TIMEZONE, ): { start: Date; end: Date; cutoffHour: number; timeZone: string }` |
| splitMultiParam | 284 | `function splitMultiParam(params: URLSearchParams, name: string): string[]` |
| parseCustomerSearchParams | 313 | `export function parseCustomerSearchParams( params: URLSearchParams, defaults?: { sort?: CustomerSortOption; defaultLimit?: number }, ): CustomerSearchFilters` |
| buildSearchQueryString | 525 | `export function buildSearchQueryString( filters: Partial&lt;CustomerSearchFilters>, ): string` |

## Direct dependencies

- [src/shared/customer.ts](../../src/shared/customer.ts)
- [src/shared/normalization.ts](../../src/shared/normalization.ts)

## Importing modules

- [scripts/verify-step14-search.mjs](../../scripts/verify-step14-search.mjs)
- [server/customer/eligibility.ts](../../server/customer/eligibility.ts)
- [server/customer/job-detail.ts](../../server/customer/job-detail.ts)
- [server/customer/matching.ts](../../server/customer/matching.ts)
- [server/customer/public-service.ts](../../server/customer/public-service.ts)
- [server/customer/search.ts](../../server/customer/search.ts)
- [src/components/customer/CustomerNavigation.tsx](../../src/components/customer/CustomerNavigation.tsx)
- [src/components/customer/Formatting.tsx](../../src/components/customer/Formatting.tsx)
- [src/components/customer/JobCard.tsx](../../src/components/customer/JobCard.tsx)
- [src/customer/CompaniesPages.tsx](../../src/customer/CompaniesPages.tsx)
- [src/customer/CustomerHomePage.tsx](../../src/customer/CustomerHomePage.tsx)
- [src/customer/ExplorePage.tsx](../../src/customer/ExplorePage.tsx)
- [src/lib/customer/discovery.ts](../../src/lib/customer/discovery.ts)
- [src/shared/customer-completion.ts](../../src/shared/customer-completion.ts)
- [tests/customer-discovery.spec.ts](../../tests/customer-discovery.spec.ts)

## Literal SQL and API references





## Validation and errors

`parseCustomerSearchParams`

Error identifiers: INVALID_CATEGORY, INVALID_COMPANY, INVALID_COUNTRY, INVALID_CURRENCY, INVALID_CURSOR, INVALID_DISCOVERED_WINDOW, INVALID_EMPLOYMENT, INVALID_FILTER, INVALID_LIMIT, INVALID_QUERY, INVALID_ROLE, INVALID_SALARY, INVALID_SALARY_PERIOD, INVALID_SENIORITY, INVALID_SORT, INVALID_WORKPLACE, SALARY_UNIT_REQUIRED
