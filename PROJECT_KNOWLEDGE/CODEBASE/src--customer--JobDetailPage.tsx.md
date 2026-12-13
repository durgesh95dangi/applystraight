# src/customer/JobDetailPage.tsx

Public job detail and employer application links; Server-rendered job/company metadata, canonical URLs and sitemap.

Source: [src/customer/JobDetailPage.tsx](../../src/customer/JobDetailPage.tsx). Snapshot SHA-256: `46082f24d50f0b1114d1da08ff07715d9442784dd96bfa0cfd6a403ebbefdd36`.

## Exports

- `JobDetailPage`
- `JobDetailContent`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| buildClientJobPostingJsonLd | 86 | `function buildClientJobPostingJsonLd( job: CustomerJobDetail, origin: string, ): Record&lt;string, unknown> \| null` |
| JobDetailPage | 192 | `export function JobDetailPage()` |
| JobDetailContent | 197 | `export function JobDetailContent({ slug, onBack, }: { slug: string; onBack?: () => void; })` |
| handleBack | 295 | `function handleBack()` |
| handleShare | 304 | `async function handleShare( canonicalSlug: string, jobTitle: string, company: string, )` |
| handleReportSubmit | 342 | `async function handleReportSubmit(e: FormEvent)` |

## Direct dependencies

- `lucide-react`
- `react`
- `react-router-dom`
- [src/components/ui/alert.tsx](../../src/components/ui/alert.tsx)
- [src/components/ui/badge.tsx](../../src/components/ui/badge.tsx)
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/card.tsx](../../src/components/ui/card.tsx)
- [src/components/ui/dialog.tsx](../../src/components/ui/dialog.tsx)
- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/ui/select-field.tsx](../../src/components/ui/select-field.tsx)
- [src/components/ui/textarea.tsx](../../src/components/ui/textarea.tsx)
- [src/components/customer/Feedback.tsx](../../src/components/customer/Feedback.tsx)
- [src/components/customer/Formatting.tsx](../../src/components/customer/Formatting.tsx)
- [src/components/customer/JobCard.tsx](../../src/components/customer/JobCard.tsx)
- [src/components/customer/PageHeader.tsx](../../src/components/customer/PageHeader.tsx)
- [src/lib/utils.ts](../../src/lib/utils.ts)
- [src/lib/customer/discovery.ts](../../src/lib/customer/discovery.ts)
- [src/lib/customer/seo.ts](../../src/lib/customer/seo.ts)
- [src/shared/customer-completion.ts](../../src/shared/customer-completion.ts)

## Importing modules

- [src/customer/JobDetailsOverlay.tsx](../../src/customer/JobDetailsOverlay.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
