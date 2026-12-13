# src/admin/jobs/JobControls.tsx

Implementation module in src/admin/jobs.

Source: [src/admin/jobs/JobControls.tsx](../../src/admin/jobs/JobControls.tsx). Snapshot SHA-256: `c818d2b0dddb8b84b53a39f59703819a7ef60fabc7684468269632c4230b3c5d`.

## Exports

- `date`
- `show`
- `emptyEffective`
- `CompanyChoice`
- `ConfirmOperation`
- `JobViews`
- `EffectiveEditor`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| date | 27 | `value: string \| null \| undefined` |
| show | 29 | `value: unknown` |
| CompanyChoice | 59 | `export function CompanyChoice({ value, onChange, name = "company_id", disabled = false, }: { value: string; onChange: (id: string) => void; name?: string; disabled?: boolean; })` |
| ConfirmOperation | 113 | `export function ConfirmOperation({ title, description, children, onClose, onConfirm, }: { title: string; description: string; children?: ReactNode; onClose: () => void; onConfirm: (reason: string) => Promise&lt;void>; })` |
| submit | 130 | `async function submit()` |
| JobViews | 194 | `export function JobViews({ company, active = "all", }: { company?: string; active?: string; })` |
| query | 201 | `view: string` |
| EffectiveEditor | 243 | `export function EffectiveEditor({ value, snapshot, onChange, }: { value: EffectiveData; snapshot: RuleSnapshot; onChange: (field: OverrideField, value: unknown) => void; })` |
| enumField | 252 | `function enumField( field: OverrideField, label: string, choices: readonly string[], )` |
| listField | 274 | `function listField( field: \| "departments_normalized" \| "teams_normalized" \| "remote_eligible_countries" \| "remote_eligible_regions", label: string, )` |

## Direct dependencies

- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/ui/input.tsx](../../src/components/ui/input.tsx)
- [src/components/ui/select-field.tsx](../../src/components/ui/select-field.tsx)
- [src/components/ui/dialog.tsx](../../src/components/ui/dialog.tsx)
- [src/components/ui/textarea.tsx](../../src/components/ui/textarea.tsx)
- `react`
- `react-router-dom`
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/shared/companies.ts](../../src/shared/companies.ts)
- [src/shared/job-management.ts](../../src/shared/job-management.ts)
- [src/shared/normalization.ts](../../src/shared/normalization.ts)
- [src/admin/companies/api.ts](../../src/admin/companies/api.ts)
- [src/admin/jobs/jobs.css](../../src/admin/jobs/jobs.css)

## Importing modules

- [src/admin/jobs/DuplicateReview.tsx](../../src/admin/jobs/DuplicateReview.tsx)
- [src/admin/jobs/JobDetails.tsx](../../src/admin/jobs/JobDetails.tsx)
- [src/admin/jobs/JobFilters.tsx](../../src/admin/jobs/JobFilters.tsx)
- [src/admin/jobs/JobForm.tsx](../../src/admin/jobs/JobForm.tsx)
- [src/admin/jobs/JobList.tsx](../../src/admin/jobs/JobList.tsx)
- [src/admin/jobs/JobReports.tsx](../../src/admin/jobs/JobReports.tsx)

## Literal SQL and API references



- `/api/admin/companies?page_size=10&q=`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
