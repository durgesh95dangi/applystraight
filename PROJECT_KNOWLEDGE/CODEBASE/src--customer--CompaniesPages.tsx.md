# src/customer/CompaniesPages.tsx

Company directory and company profiles.

Source: [src/customer/CompaniesPages.tsx](../../src/customer/CompaniesPages.tsx). Snapshot SHA-256: `e557c0e338d3e6484bbaa0ed47d93874093c23bf8ba90c25dd2acdcfd2adb172`.

## Exports

- `CompaniesDirectoryPage`
- `CompanyProfilePage`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| parseCompanyUrlFilters | 74 | `function parseCompanyUrlFilters( params: URLSearchParams, ): CompanyDirectoryFilters` |
| companyFiltersToUrl | 98 | `function companyFiltersToUrl( filters: CompanyDirectoryFilters, ): URLSearchParams` |
| CompaniesDirectoryPage | 111 | `export function CompaniesDirectoryPage()` |
| commitFilters | 145 | `function commitFilters(next: CompanyDirectoryFilters)` |
| handleLoadMore | 181 | `async function handleLoadMore()` |
| clearFilters | 206 | `function clearFilters()` |
| filterForm | 252 | `surface: "sidebar" \| "drawer", target: CompanyDirectoryFilters, onChange: (next: CompanyDirectoryFilters) => void` |
| CompanyProfilePage | 606 | `export function CompanyProfilePage()` |
| updateJobParams | 717 | `function updateJobParams(mutator: (next: URLSearchParams) => void)` |
| handleLoadMoreJobs | 725 | `async function handleLoadMoreJobs()` |

## Direct dependencies

- `lucide-react`
- `react`
- `react-router-dom`
- [src/components/ui/alert.tsx](../../src/components/ui/alert.tsx)
- [src/components/ui/badge.tsx](../../src/components/ui/badge.tsx)
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/card.tsx](../../src/components/ui/card.tsx)
- [src/components/ui/checkbox.tsx](../../src/components/ui/checkbox.tsx)
- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/ui/select-field.tsx](../../src/components/ui/select-field.tsx)
- [src/components/ui/sheet.tsx](../../src/components/ui/sheet.tsx)
- [src/components/customer/CompanyCard.tsx](../../src/components/customer/CompanyCard.tsx)
- [src/components/customer/Controls.tsx](../../src/components/customer/Controls.tsx)
- [src/components/customer/Feedback.tsx](../../src/components/customer/Feedback.tsx)
- [src/components/customer/Formatting.tsx](../../src/components/customer/Formatting.tsx)
- [src/components/customer/JobCard.tsx](../../src/components/customer/JobCard.tsx)
- [src/components/customer/PageHeader.tsx](../../src/components/customer/PageHeader.tsx)
- [src/lib/customer/discovery.ts](../../src/lib/customer/discovery.ts)
- [src/lib/customer/seo.ts](../../src/lib/customer/seo.ts)
- [src/shared/customer-completion.ts](../../src/shared/customer-completion.ts)
- [src/shared/jobs-discovery.ts](../../src/shared/jobs-discovery.ts)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references





## Validation and errors

`parseCompanyUrlFilters`

Error identifiers: See delegated service/error types; no literal codes discovered.
