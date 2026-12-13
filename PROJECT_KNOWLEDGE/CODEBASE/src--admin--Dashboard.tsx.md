# src/admin/Dashboard.tsx

Implementation module in src/admin.

Source: [src/admin/Dashboard.tsx](../../src/admin/Dashboard.tsx). Snapshot SHA-256: `436dd679a9c3745588fd530d29bf96a506f781b8f17d09d61f276473d252f6b7`.

## Exports

- `StatCard`
- `AdminActivity`
- `ActivityList`
- `Dashboard`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| StatCard | 33 | `export function StatCard({ id, title, value, icon: Icon, supporting, loading = false, info, to, linkLabel, }: { id?: string; title: string; value: number \| null; icon: LucideIcon; supporting?: string; loading?: boolean; info?: string; to?: string; linkLabel?: string; })` |
| ActivityList | 98 | `export function ActivityList({ items }: { items: readonly AdminActivity[] })` |
| amount | 125 | `value: unknown` |
| stamp | 127 | `value: unknown, empty = "Not scheduled"` |
| friendlyAction | 129 | `action: string` |
| Dashboard | 152 | `export default function Dashboard()` |
| runProviderSync | 265 | `async function runProviderSync(providerId: string, providerLabel: string)` |

## Direct dependencies

- [src/admin/components/InfoTip.tsx](../../src/admin/components/InfoTip.tsx)
- `lucide-react`
- `react`
- `react-router-dom`
- [src/components/ui/card.tsx](../../src/components/ui/card.tsx)
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [src/shared/companies.ts](../../src/shared/companies.ts)
- [src/admin/companies/api.ts](../../src/admin/companies/api.ts)
- [src/admin/components/FeedbackNotice.tsx](../../src/admin/components/FeedbackNotice.tsx)
- [src/admin/components/Page.tsx](../../src/admin/components/Page.tsx)

## Importing modules

- [src/admin/AdminApp.tsx](../../src/admin/AdminApp.tsx)
- [src/admin/ats/BoardWorkspace.tsx](../../src/admin/ats/BoardWorkspace.tsx)
- [src/admin/companies/CompanyDetails.tsx](../../src/admin/companies/CompanyDetails.tsx)
- [src/admin/companies/components.tsx](../../src/admin/companies/components.tsx)
- [src/admin/intelligence/IntelligencePage.tsx](../../src/admin/intelligence/IntelligencePage.tsx)
- [src/admin/normalization/NormalizationPage.tsx](../../src/admin/normalization/NormalizationPage.tsx)
- [src/DesignSystem.tsx](../../src/DesignSystem.tsx)

## Literal SQL and API references



- `/api/admin/dashboard`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
