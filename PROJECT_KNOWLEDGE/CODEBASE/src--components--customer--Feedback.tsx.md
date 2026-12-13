# src/components/customer/Feedback.tsx

Implementation module in src/components/customer.

Source: [src/components/customer/Feedback.tsx](../../src/components/customer/Feedback.tsx). Snapshot SHA-256: `5c679ac07664dc026506b97bccb435b8c4e37bc0816607aaf9eaa3e2bfb4589c`.

## Exports

- `EmptyState`
- `ErrorState`
- `LoadingSkeleton`
- `Avatar`
- `StatusIndicator`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| EmptyState | 24 | `export function EmptyState({ title, description, icon: Icon = CircleDashed, action, className, }: { title: string; description: string; icon?: LucideIcon; action?: ReactNode; className?: string; })` |
| ErrorState | 56 | `export function ErrorState({ title = "Something went wrong", description, onRetry, action, }: { title?: string; description: string; onRetry?: () => void; action?: ReactNode; })` |
| LoadingSkeleton | 88 | `export function LoadingSkeleton({ rows = 3, className, }: { rows?: number; className?: string; })` |
| Avatar | 115 | `export function Avatar({ name, src, size = "default", }: { name: string; src?: string \| null; size?: "sm" \| "default" \| "lg"; })` |
| StatusIndicator | 141 | `export function StatusIndicator({ tone = "neutral", label, }: { tone?: "success" \| "warning" \| "destructive" \| "info" \| "neutral"; label: string; })` |

## Direct dependencies

- `lucide-react`
- `lucide-react`
- `react`
- [src/components/ui/alert.tsx](../../src/components/ui/alert.tsx)
- [src/components/ui/card.tsx](../../src/components/ui/card.tsx)
- [src/components/ui/avatar.tsx](../../src/components/ui/avatar.tsx)
- [src/components/ui/badge.tsx](../../src/components/ui/badge.tsx)
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/empty.tsx](../../src/components/ui/empty.tsx)
- [src/components/ui/skeleton.tsx](../../src/components/ui/skeleton.tsx)
- [src/lib/utils.ts](../../src/lib/utils.ts)

## Importing modules

- [src/components/customer/CompanyCard.tsx](../../src/components/customer/CompanyCard.tsx)
- [src/components/customer/CustomerNavigation.tsx](../../src/components/customer/CustomerNavigation.tsx)
- [src/components/customer/JobCard.tsx](../../src/components/customer/JobCard.tsx)
- [src/customer/CompaniesPages.tsx](../../src/customer/CompaniesPages.tsx)
- [src/customer/CustomerApp.tsx](../../src/customer/CustomerApp.tsx)
- [src/customer/CustomerHomePage.tsx](../../src/customer/CustomerHomePage.tsx)
- [src/customer/ExplorePage.tsx](../../src/customer/ExplorePage.tsx)
- [src/customer/JobDetailPage.tsx](../../src/customer/JobDetailPage.tsx)
- [src/customer/ProfilePages.tsx](../../src/customer/ProfilePages.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
