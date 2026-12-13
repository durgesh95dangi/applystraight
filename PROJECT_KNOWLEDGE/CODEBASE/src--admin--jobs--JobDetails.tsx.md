# src/admin/jobs/JobDetails.tsx

Manual jobs, publication, overrides and closure.

Source: [src/admin/jobs/JobDetails.tsx](../../src/admin/jobs/JobDetails.tsx). Snapshot SHA-256: `5bce19bb6cc9bb31886621c60cde8b19fd0b47266ca51e9ced8dcb88f5e0a492`.

## Exports

- `JobDetails`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| Facts | 37 | `function Facts({ values }: { values: Record&lt;string, unknown> })` |
| CorrectionHistory | 49 | `function CorrectionHistory({ id }: { id: string })` |
| Activity | 113 | `function Activity({ id }: { id: string })` |
| SourceViewer | 188 | `function SourceViewer({ id }: { id: string })` |
| load | 192 | `async function load()` |
| JobDetails | 226 | `export default function JobDetails()` |
| act | 247 | `function act(action: string)` |

## Direct dependencies

- [src/components/ui/collapsible.tsx](../../src/components/ui/collapsible.tsx)
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/tabs.tsx](../../src/components/ui/tabs.tsx)
- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/ui/textarea.tsx](../../src/components/ui/textarea.tsx)
- [src/components/ui/table.tsx](../../src/components/ui/table.tsx)
- `react`
- `react-router-dom`
- [src/shared/job-management.ts](../../src/shared/job-management.ts)
- [src/admin/companies/api.ts](../../src/admin/companies/api.ts)
- [src/admin/components/Page.tsx](../../src/admin/components/Page.tsx)
- [src/admin/companies/components.tsx](../../src/admin/companies/components.tsx)
- [src/admin/jobs/JobControls.tsx](../../src/admin/jobs/JobControls.tsx)
- [src/admin/jobs/JobReports.tsx](../../src/admin/jobs/JobReports.tsx)
- [src/admin/intelligence/JobIntelligenceSummary.tsx](../../src/admin/intelligence/JobIntelligenceSummary.tsx)

## Importing modules

- [src/admin/AdminApp.tsx](../../src/admin/AdminApp.tsx)

## Literal SQL and API references



- `/api/admin/jobs/`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
