# src/admin/jobs/DuplicateReview.tsx

Duplicate candidates and reversible suppression.

Source: [src/admin/jobs/DuplicateReview.tsx](../../src/admin/jobs/DuplicateReview.tsx). Snapshot SHA-256: `8756b78b8fe4eb9e79ae3830243f907a1891b4e1cd94191377e2243c0decae51`.

## Exports

- `DuplicateReview`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| Comparison | 40 | `function Comparison({ pair, onSaved, }: { pair: DuplicateCandidate; onSaved: () => void; })` |
| DrawerCompanyChoice | 204 | `function DrawerCompanyChoice({ initialValue }: { initialValue: string })` |
| DuplicateReview | 208 | `export default function DuplicateReview()` |
| filters | 260 | `function filters(event: FormEvent&lt;HTMLFormElement>)` |

## Direct dependencies

- [src/components/ui/table.tsx](../../src/components/ui/table.tsx)
- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/ui/select-field.tsx](../../src/components/ui/select-field.tsx)
- [src/components/ui/input.tsx](../../src/components/ui/input.tsx)
- `react`
- `react-router-dom`
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/shared/job-management.ts](../../src/shared/job-management.ts)
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [src/admin/companies/api.ts](../../src/admin/companies/api.ts)
- [src/admin/components/FilterDrawer.tsx](../../src/admin/components/FilterDrawer.tsx)
- [src/admin/components/Page.tsx](../../src/admin/components/Page.tsx)
- [src/admin/companies/components.tsx](../../src/admin/companies/components.tsx)
- [src/admin/jobs/JobControls.tsx](../../src/admin/jobs/JobControls.tsx)

## Importing modules

- [src/admin/AdminApp.tsx](../../src/admin/AdminApp.tsx)

## Literal SQL and API references



- `/api/admin/jobs/`
- `/api/admin/jobs/duplicates/`
- `/api/admin/jobs/duplicates?`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
