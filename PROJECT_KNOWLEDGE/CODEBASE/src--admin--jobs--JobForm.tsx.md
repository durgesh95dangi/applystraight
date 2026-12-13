# src/admin/jobs/JobForm.tsx

Implementation module in src/admin/jobs.

Source: [src/admin/jobs/JobForm.tsx](../../src/admin/jobs/JobForm.tsx). Snapshot SHA-256: `0ab8d9397d5a4bead71c5e8c3325ef52df5a9c9ff70e4b88fdd4a88bbafc6361`.

## Exports

- `JobForm`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| localDateTime | 35 | `function localDateTime(timestamp: string)` |
| editableInput | 41 | `function editableInput(input: NormalizationInput): NormalizationInput` |
| Form | 63 | `function Form({ detail, company: initialCompany, config, }: { detail?: JobDetail; company: string; config: NormalizationConfiguration; })` |
| change | 118 | `function change(field: OverrideField, value: unknown)` |
| normalize | 127 | `async function normalize()` |
| submit | 150 | `async function submit(event: FormEvent&lt;HTMLFormElement>)` |
| JobForm | 512 | `export default function JobForm()` |

## Direct dependencies

- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/ui/select-field.tsx](../../src/components/ui/select-field.tsx)
- [src/components/ui/input.tsx](../../src/components/ui/input.tsx)
- [src/components/ui/textarea.tsx](../../src/components/ui/textarea.tsx)
- [src/components/ui/collapsible.tsx](../../src/components/ui/collapsible.tsx)
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- `react`
- `react-router-dom`
- [src/shared/job-management.ts](../../src/shared/job-management.ts)
- [src/shared/normalization.ts](../../src/shared/normalization.ts)
- [src/admin/companies/api.ts](../../src/admin/companies/api.ts)
- [src/admin/components/Page.tsx](../../src/admin/components/Page.tsx)
- [src/admin/companies/components.tsx](../../src/admin/companies/components.tsx)
- [src/admin/jobs/JobControls.tsx](../../src/admin/jobs/JobControls.tsx)

## Importing modules

- [src/admin/AdminApp.tsx](../../src/admin/AdminApp.tsx)

## Literal SQL and API references



- `/api/admin/jobs`
- `/api/admin/jobs/`
- `/api/admin/jobs/normalize`
- `/api/admin/jobs/statistics`
- `/api/admin/normalization/configuration`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
