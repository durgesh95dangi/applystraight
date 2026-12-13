# src/components/ui/select-field.tsx

Locally owned shared UI primitive.

Source: [src/components/ui/select-field.tsx](../../src/components/ui/select-field.tsx). Snapshot SHA-256: `fabf317c2d4ad74baee79e97a0b9b7403c7055ae6127d8aca89648e9d7afed78`.

## Exports

- `SelectOption`
- `SelectField`
- `MultiSelectOption`
- `MultiSelectField`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| encode | 20 | `value: string` |
| optionText | 21 | `function optionText(children: React.ReactNode): string` |
| SelectOption | 37 | `export function SelectOption({ value, children, ...props }: OptionProps)` |
| firstOption | 45 | `function firstOption(children: React.ReactNode): string \| undefined` |
| SelectField | 68 | `export function SelectField({ value: controlledValue, defaultValue, onValueChange, name, required, disabled, children, className, ...props }: SelectFieldProps)` |
| reset | 87 | `` |
| MultiSelectField | 151 | `export function MultiSelectField({ allLabel = "All options", summaryLabel, options, selected, onToggle, onClear, size = "default", align = "start", disabled = false, className, contentClassName, searchable = false, searchPlaceholder = "Filter options…", "aria-label": ariaLabel, }: { allLabel?: string; summaryLabel?: (count: number) => string; options: MultiSelectOption[]; selected: string[]; onToggle: (value: string) => void; onClear?: () => void; size?: "sm" \| "default"; align?: "start" \| "center" \| "end"; disabled?: boolean; className?: string; contentClassName?: string; searchable?: boolean; searchPlaceholder?: string; "aria-label"?: string; })` |

## Direct dependencies

- `react`
- [src/lib/utils.ts](../../src/lib/utils.ts)
- [src/components/ui/checkbox.tsx](../../src/components/ui/checkbox.tsx)
- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/ui/popover.tsx](../../src/components/ui/popover.tsx)
- [src/components/ui/search-field.tsx](../../src/components/ui/search-field.tsx)
- [src/components/ui/select.tsx](../../src/components/ui/select.tsx)

## Importing modules

- [src/admin/AdministrationPages.tsx](../../src/admin/AdministrationPages.tsx)
- [src/admin/ats/BoardForm.tsx](../../src/admin/ats/BoardForm.tsx)
- [src/admin/ats/BoardWorkspace.tsx](../../src/admin/ats/BoardWorkspace.tsx)
- [src/admin/ats/ExtractionDialog.tsx](../../src/admin/ats/ExtractionDialog.tsx)
- [src/admin/companies/CompanyBulkActions.tsx](../../src/admin/companies/CompanyBulkActions.tsx)
- [src/admin/companies/CompanyFilters.tsx](../../src/admin/companies/CompanyFilters.tsx)
- [src/admin/companies/CompanyForm.tsx](../../src/admin/companies/CompanyForm.tsx)
- [src/admin/companies/CompanyList.tsx](../../src/admin/companies/CompanyList.tsx)
- [src/admin/companies/CompanyScheduleFields.tsx](../../src/admin/companies/CompanyScheduleFields.tsx)
- [src/admin/imports/CompanyImportPage.tsx](../../src/admin/imports/CompanyImportPage.tsx)
- [src/admin/intelligence/IntelligencePage.tsx](../../src/admin/intelligence/IntelligencePage.tsx)
- [src/admin/jobs/DuplicateReview.tsx](../../src/admin/jobs/DuplicateReview.tsx)
- [src/admin/jobs/JobControls.tsx](../../src/admin/jobs/JobControls.tsx)
- [src/admin/jobs/JobFilters.tsx](../../src/admin/jobs/JobFilters.tsx)
- [src/admin/jobs/JobForm.tsx](../../src/admin/jobs/JobForm.tsx)
- [src/admin/jobs/JobList.tsx](../../src/admin/jobs/JobList.tsx)
- [src/admin/jobs/JobReports.tsx](../../src/admin/jobs/JobReports.tsx)
- [src/admin/normalization/NormalizationPage.tsx](../../src/admin/normalization/NormalizationPage.tsx)
- [src/admin/normalization/NormalizedPreview.tsx](../../src/admin/normalization/NormalizedPreview.tsx)
- [src/admin/SynchronizationPage.tsx](../../src/admin/SynchronizationPage.tsx)
- [src/customer/CompaniesPages.tsx](../../src/customer/CompaniesPages.tsx)
- [src/customer/ExplorePage.tsx](../../src/customer/ExplorePage.tsx)
- [src/customer/JobDetailPage.tsx](../../src/customer/JobDetailPage.tsx)
- [src/customer/OnboardingPage.tsx](../../src/customer/OnboardingPage.tsx)
- [src/customer/ProfilePages.tsx](../../src/customer/ProfilePages.tsx)
- [src/DesignSystem.tsx](../../src/DesignSystem.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
