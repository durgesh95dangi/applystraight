# src/admin/normalization/NormalizationPage.tsx

Deterministic normalization and versioned rules.

Source: [src/admin/normalization/NormalizationPage.tsx](../../src/admin/normalization/NormalizationPage.tsx). Snapshot SHA-256: `b318e5afbe5abaee633499fd1b5d3a4c129908fd35d70d73bd10dacefda47879`.

## Exports

- `NormalizationPage`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| send | 49 | `path: string, data: unknown, method = "POST"` |
| TaxonomyEditor | 55 | `function TaxonomyEditor({ snapshot, kind, changed, }: { snapshot: RuleSnapshot; kind: "categories" \| "roles"; changed: () => void; })` |
| save | 69 | `async function save(event: FormEvent&lt;HTMLFormElement>)` |
| RuleEditor | 231 | `function RuleEditor({ snapshot, changed, section = "all", pattern = "", }: { snapshot: RuleSnapshot; changed: () => void; section?: "all" \| "location" \| "employment"; pattern?: string; })` |
| make | 280 | `function make(form: HTMLFormElement): NormalizationRule` |
| save | 314 | `async function save(event: FormEvent&lt;HTMLFormElement>)` |
| testRule | 335 | `async function testRule(form: HTMLFormElement)` |
| Playground | 648 | `function Playground()` |
| run | 653 | `async function run(event: FormEvent&lt;HTMLFormElement>)` |
| NormalizationPage | 733 | `export default function NormalizationPage()` |
| refresh | 742 | `` |
| rerun | 758 | `async function rerun()` |

## Direct dependencies

- [src/components/ui/table.tsx](../../src/components/ui/table.tsx)
- [src/admin/components/RecordDetails.tsx](../../src/admin/components/RecordDetails.tsx)
- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/ui/input.tsx](../../src/components/ui/input.tsx)
- [src/components/ui/select-field.tsx](../../src/components/ui/select-field.tsx)
- [src/components/ui/textarea.tsx](../../src/components/ui/textarea.tsx)
- [src/components/ui/collapsible.tsx](../../src/components/ui/collapsible.tsx)
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/tabs.tsx](../../src/components/ui/tabs.tsx)
- `react`
- `react-router-dom`
- [src/shared/normalization.ts](../../src/shared/normalization.ts)
- [src/admin/companies/api.ts](../../src/admin/companies/api.ts)
- [src/admin/components/Page.tsx](../../src/admin/components/Page.tsx)
- [src/admin/Dashboard.tsx](../../src/admin/Dashboard.tsx)
- `lucide-react`
- [src/admin/normalization/NormalizedPreview.tsx](../../src/admin/normalization/NormalizedPreview.tsx)
- [src/admin/normalization/review.ts](../../src/admin/normalization/review.ts)
- [src/admin/normalization/normalization.css](../../src/admin/normalization/normalization.css)

## Importing modules

- [src/admin/AdminApp.tsx](../../src/admin/AdminApp.tsx)

## Literal SQL and API references



- `/api/admin/normalization`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
