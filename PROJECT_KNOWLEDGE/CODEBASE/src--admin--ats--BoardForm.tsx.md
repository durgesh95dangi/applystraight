# src/admin/ats/BoardForm.tsx

Implementation module in src/admin/ats.

Source: [src/admin/ats/BoardForm.tsx](../../src/admin/ats/BoardForm.tsx). Snapshot SHA-256: `682ab2d399d250e43c1f19c2c1d2a13e9fa624866928fc05322f7e2169f3ed2e`.

## Exports

- `ConnectionResultPanel`
- `BoardForm`
- `BoardFormDialog`
- `BoardViewDialog`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| restoreBoardFocus | 38 | `function restoreBoardFocus(board?: CompanyBoard, view = false)` |
| ConnectionResultPanel | 56 | `export function ConnectionResultPanel({ result, }: { result: ConnectionResult; })` |
| CompanyPicker | 102 | `function CompanyPicker({ onSelect }: { onSelect: (id: string) => void })` |
| BoardForm | 154 | `export function BoardForm({ board, company, onSaved, onCancel, }: { board?: CompanyBoard; company?: { id: string; name: string }; onSaved: (board: CompanyBoard) => void; onCancel: () => void; })` |
| unload | 192 | `event: BeforeUnloadEvent` |
| update | 201 | `changes: Partial&lt;BoardInput>, connection = false` |
| accept | 216 | `function accept(hit: Extract&lt;Detection, { status: "supported" }>)` |
| changePage | 221 | `function changePage(raw: string)` |
| test | 308 | `async function test()` |
| save | 341 | `async function save(event: FormEvent)` |
| close | 392 | `` |
| BoardFormDialog | 640 | `export function BoardFormDialog({ board, company, onSaved, onClose, }: { board?: CompanyBoard; company?: { id: string; name: string }; onSaved: (board: CompanyBoard) => void; onClose: () => void; })` |
| BoardViewDialog | 688 | `export function BoardViewDialog({ board, onClose, }: { board: CompanyBoard; onClose: () => void; })` |

## Direct dependencies

- [src/components/ui/collapsible.tsx](../../src/components/ui/collapsible.tsx)
- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/ui/select-field.tsx](../../src/components/ui/select-field.tsx)
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/checkbox.tsx](../../src/components/ui/checkbox.tsx)
- [src/components/ui/dialog.tsx](../../src/components/ui/dialog.tsx)
- `react`
- `lucide-react`
- `react-router-dom`
- [src/components/ui/input.tsx](../../src/components/ui/input.tsx)
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [src/shared/companies.ts](../../src/shared/companies.ts)
- [src/admin/companies/api.ts](../../src/admin/companies/api.ts)
- [src/admin/components/Page.tsx](../../src/admin/components/Page.tsx)

## Importing modules

- [src/admin/ats/BoardWorkspace.tsx](../../src/admin/ats/BoardWorkspace.tsx)

## Literal SQL and API references



- `/api/admin/ats/discover`
- `/api/admin/ats/test`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
