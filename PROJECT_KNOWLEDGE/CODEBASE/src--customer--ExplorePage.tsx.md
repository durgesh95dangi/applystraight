# src/customer/ExplorePage.tsx

Guest search, filters, suggestions and recent jobs.

Source: [src/customer/ExplorePage.tsx](../../src/customer/ExplorePage.tsx). Snapshot SHA-256: `9499ce1707332a44372f24d3166c22c06001e0b9e3b0cf28b48a89afd2162d57`.

## Exports

- `ExplorePage`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| createEmptyFilters | 91 | `function createEmptyFilters(): CustomerSearchFilters` |
| toggleStringValue | 114 | `function toggleStringValue(list: string[], val: string): string[]` |
| countActiveFilters | 118 | `function countActiveFilters(filters: CustomerSearchFilters): number` |
| toUrlParams | 135 | `function toUrlParams(filters: CustomerSearchFilters): URLSearchParams` |
| FacetChecklistGroup | 145 | `function FacetChecklistGroup({ title, options, selected, onToggle, onClear, allLabel, searchable = false, searchPlaceholder = "Filter options…", divided = true, }: { title: string; options: CustomerFacetOption[]; selected: string[]; onToggle: (value: string) => void; onClear: () => void; allLabel: string; searchable?: boolean; searchPlaceholder?: string; divided?: boolean; })` |
| FilterControlsBody | 197 | `function FilterControlsBody({ filters, facets, onChange, onClearAll, layout = "drawer", }: { filters: CustomerSearchFilters; facets: CustomerFilterFacets \| null; onChange: (next: CustomerSearchFilters) => void; onClearAll: () => void; layout?: "panel" \| "drawer"; })` |
| FacetFilterSubmenu | 595 | `function FacetFilterSubmenu({ title, icon: Icon, allLabel, options, selected, onToggle, onClear, searchable = false, searchPlaceholder = "Search options…", }: { title: string; icon: LucideIcon; allLabel: string; options: CustomerFacetOption[]; selected: string[]; onToggle: (value: string) => void; onClear: () => void; searchable?: boolean; searchPlaceholder?: string; })` |
| RadioFilterSubmenu | 696 | `function RadioFilterSubmenu({ title, icon: Icon, value, options, onValueChange, }: { title: string; icon: LucideIcon; value: string; options: { value: string; label: string }[]; onValueChange: (value: string) => void; })` |
| SalaryFilterSubmenu | 728 | `function SalaryFilterSubmenu({ filters, facets, onChange, }: { filters: CustomerSearchFilters; facets: CustomerFilterFacets; onChange: (next: CustomerSearchFilters) => void; })` |
| DesktopExploreFilterMenu | 890 | `function DesktopExploreFilterMenu({ filters, facets, onChange, onClearAll, }: { filters: CustomerSearchFilters; facets: CustomerFilterFacets; onChange: (next: CustomerSearchFilters) => void; onClearAll: () => void; })` |
| ExplorePage | 1090 | `export function ExplorePage()` |
| commitFilters | 1153 | `function commitFilters(next: CustomerSearchFilters)` |
| clearAllFilters | 1157 | `function clearAllFilters()` |
| handleLoadMore | 1230 | `async function handleLoadMore()` |

## Direct dependencies

- `lucide-react`
- `react`
- `react-router-dom`
- [src/components/ui/badge.tsx](../../src/components/ui/badge.tsx)
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/input.tsx](../../src/components/ui/input.tsx)
- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/ui/search-field.tsx](../../src/components/ui/search-field.tsx)
- [src/components/ui/dropdown-menu.tsx](../../src/components/ui/dropdown-menu.tsx)
- [src/components/ui/select-field.tsx](../../src/components/ui/select-field.tsx)
- [src/components/ui/sheet.tsx](../../src/components/ui/sheet.tsx)
- [src/components/customer/Controls.tsx](../../src/components/customer/Controls.tsx)
- [src/components/customer/Feedback.tsx](../../src/components/customer/Feedback.tsx)
- [src/components/customer/JobCard.tsx](../../src/components/customer/JobCard.tsx)
- [src/components/customer/PageHeader.tsx](../../src/components/customer/PageHeader.tsx)
- [src/lib/customer/discovery.ts](../../src/lib/customer/discovery.ts)
- [src/lib/customer/session.tsx](../../src/lib/customer/session.tsx)
- [src/lib/customer/seo.ts](../../src/lib/customer/seo.ts)
- [src/lib/utils.ts](../../src/lib/utils.ts)
- [src/shared/jobs-discovery.ts](../../src/shared/jobs-discovery.ts)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
