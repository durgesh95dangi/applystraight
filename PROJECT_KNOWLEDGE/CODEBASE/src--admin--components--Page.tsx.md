# src/admin/components/Page.tsx

Implementation module in src/admin/components.

Source: [src/admin/components/Page.tsx](../../src/admin/components/Page.tsx). Snapshot SHA-256: `77cebd82ca3f46093ab1631bf2fc8006006fb8fce7ff9560634351d8f83ce3ff`.

## Exports

- `AdminHeading`
- `AdminPageHeader`
- `StatusBadge`
- `SectionCard`
- `EmptyState`
- `ErrorState`
- `LoadingSkeleton`
- `PageLoading`
- `AccessDenied`
- `AdminPagePlaceholder`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| AdminHeading | 14 | `export function AdminHeading({ title, description, as = "h2", }: { title: string; description?: string; as?: "h1" \| "h2" \| "h3"; })` |
| AdminPageHeader | 34 | `export function AdminPageHeader({ title, description, children, }: { title: string; description: string; children?: ReactNode; })` |
| StatusBadge | 53 | `export function StatusBadge({ children, tone = "neutral", }: { children: ReactNode; tone?: "neutral" \| "success"; })` |
| SectionCard | 70 | `export function SectionCard({ title, description, action, children, className = "", }: { title: string; description?: string; action?: ReactNode; children: ReactNode; className?: string; })` |
| EmptyState | 96 | `export function EmptyState({ title, description, icon: Icon = CircleDashed, children, compact = false, }: { title: string; description: string; icon?: LucideIcon; children?: ReactNode; compact?: boolean; })` |
| ErrorState | 120 | `export function ErrorState({ title = "We couldn’t load this page", description = "Please check your connection and try again.", onRetry, }: { title?: string; description?: string; onRetry?: () => void; })` |
| LoadingSkeleton | 145 | `export function LoadingSkeleton({ className = "" }: { className?: string })` |
| PageLoading | 151 | `export function PageLoading()` |
| AccessDenied | 177 | `export function AccessDenied()` |
| AdminPagePlaceholder | 196 | `export function AdminPagePlaceholder({ page, children, }: { page: AdminNavigationItem; children?: ReactNode; })` |

## Direct dependencies

- [src/admin/components/InfoTip.tsx](../../src/admin/components/InfoTip.tsx)
- `react`
- `lucide-react`
- `lucide-react`
- `react-router-dom`
- [src/components/ui/card.tsx](../../src/components/ui/card.tsx)
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/badge.tsx](../../src/components/ui/badge.tsx)
- [src/components/ui/alert.tsx](../../src/components/ui/alert.tsx)
- [src/components/ui/skeleton.tsx](../../src/components/ui/skeleton.tsx)
- [src/components/ui/empty.tsx](../../src/components/ui/empty.tsx)
- [src/admin/navigation.ts](../../src/admin/navigation.ts)

## Importing modules

- [src/admin/AdminApp.tsx](../../src/admin/AdminApp.tsx)
- [src/admin/AdministrationPages.tsx](../../src/admin/AdministrationPages.tsx)
- [src/admin/AdminLayout.tsx](../../src/admin/AdminLayout.tsx)
- [src/admin/ats/BoardForm.tsx](../../src/admin/ats/BoardForm.tsx)
- [src/admin/ats/BoardWorkspace.tsx](../../src/admin/ats/BoardWorkspace.tsx)
- [src/admin/ats/BoardWorkspace.tsx](../../src/admin/ats/BoardWorkspace.tsx)
- [src/admin/companies/CompanyDetails.tsx](../../src/admin/companies/CompanyDetails.tsx)
- [src/admin/companies/CompanyForm.tsx](../../src/admin/companies/CompanyForm.tsx)
- [src/admin/companies/CompanyList.tsx](../../src/admin/companies/CompanyList.tsx)
- [src/admin/companies/CompanySyncSettings.tsx](../../src/admin/companies/CompanySyncSettings.tsx)
- [src/admin/companies/components.tsx](../../src/admin/companies/components.tsx)
- [src/admin/Dashboard.tsx](../../src/admin/Dashboard.tsx)
- [src/admin/imports/CompanyImportPage.tsx](../../src/admin/imports/CompanyImportPage.tsx)
- [src/admin/imports/CompanyImportPage.tsx](../../src/admin/imports/CompanyImportPage.tsx)
- [src/admin/intelligence/IntelligencePage.tsx](../../src/admin/intelligence/IntelligencePage.tsx)
- [src/admin/intelligence/JobIntelligenceSummary.tsx](../../src/admin/intelligence/JobIntelligenceSummary.tsx)
- [src/admin/jobs/DuplicateReview.tsx](../../src/admin/jobs/DuplicateReview.tsx)
- [src/admin/jobs/JobDetails.tsx](../../src/admin/jobs/JobDetails.tsx)
- [src/admin/jobs/JobForm.tsx](../../src/admin/jobs/JobForm.tsx)
- [src/admin/jobs/JobList.tsx](../../src/admin/jobs/JobList.tsx)
- [src/admin/jobs/JobList.tsx](../../src/admin/jobs/JobList.tsx)
- [src/admin/jobs/JobReports.tsx](../../src/admin/jobs/JobReports.tsx)
- [src/admin/jobs/StoredJobs.tsx](../../src/admin/jobs/StoredJobs.tsx)
- [src/admin/normalization/NormalizationPage.tsx](../../src/admin/normalization/NormalizationPage.tsx)
- [src/admin/SynchronizationPage.tsx](../../src/admin/SynchronizationPage.tsx)
- [src/DesignSystem.tsx](../../src/DesignSystem.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
