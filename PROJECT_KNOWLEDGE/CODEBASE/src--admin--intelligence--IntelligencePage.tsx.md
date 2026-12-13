# src/admin/intelligence/IntelligencePage.tsx

Role taxonomy, skills, classification and protected corrections.

Source: [src/admin/intelligence/IntelligencePage.tsx](../../src/admin/intelligence/IntelligencePage.tsx). Snapshot SHA-256: `402652c2638e96e4255848997206382a8f9a4af9feecbdce4c08fef75e137b54`.

## Exports

- `IntelligencePage`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| send | 88 | `path: string, data: unknown, method = "POST"` |
| useRetainedResource | 94 | `function useRetainedResource&lt;T>(path: string)` |
| human | 104 | `function human(text: string)` |
| display | 107 | `function display(value: unknown)` |
| Notice | 115 | `function Notice({ children }: { children: ReactNode })` |
| Pager | 118 | `function Pager({ page, total, onPage, }: { page: number; total: number; onPage: (value: number) => void; })` |
| Records | 150 | `function Records({ rows, columns, action, cell, }: { rows: Row[]; columns: string[]; action?: (row: Row) => ReactNode; cell?: (row: Row, key: string) => ReactNode; })` |
| defaultValues | 217 | `function defaultValues(parent?: { key: string; id: string }): Row` |
| RecordForm | 239 | `function RecordForm({ kind, record, config, parent, saved, cancel, }: { kind: IntelligenceKind; record?: Row; config: IntelligenceConfig; parent?: { key: string; id: string }; saved: () => void; cancel: () => void; })` |
| submit | 258 | `async function submit(event: FormEvent&lt;HTMLFormElement>)` |
| Collection | 403 | `function Collection({ kind, config, changed, parent, }: { kind: IntelligenceKind; config: IntelligenceConfig; changed: () => void; parent?: { key: string; id: string }; })` |
| reload | 428 | `` |
| Merge | 767 | `function Merge({ kind, id, config, changed, }: { kind: "roles" \| "skills"; id: string; config: IntelligenceConfig; changed: () => void; })` |
| Detail | 841 | `function Detail({ kind, id, config, changed, }: { kind: "roles" \| "skills"; id: string; config: IntelligenceConfig; changed: () => void; })` |
| reload | 867 | `` |
| MultiPicker | 1011 | `function MultiPicker({ label, rows, value, onChange, }: { label: string; rows: IntelligenceRow[]; value: string[]; onChange: (ids: string[]) => void; })` |
| Review | 1085 | `function Review({ config, changed, }: { config: IntelligenceConfig; changed: () => void; })` |
| action | 1108 | `async function action(path: string, body: Row)` |
| correct | 1123 | `async function correct(event: FormEvent)` |
| Tester | 1386 | `function Tester({ config }: { config: IntelligenceConfig })` |
| test | 1392 | `async function test(event: FormEvent&lt;HTMLFormElement>)` |
| Backfill | 1554 | `function Backfill({ config, changed, }: { config: IntelligenceConfig; changed: () => void; })` |
| Settings | 1665 | `function Settings({ config, changed, }: { config: IntelligenceConfig; changed: () => void; })` |
| Overview | 1719 | `function Overview({ config, changed, }: { config: IntelligenceConfig; changed: () => void; })` |
| Transfer | 1838 | `function Transfer({ config, changed, }: { config: IntelligenceConfig; changed: () => void; })` |
| run | 1850 | `async function run(isPreview: boolean)` |
| ImportHistory | 1973 | `function ImportHistory()` |
| IntelligencePage | 1988 | `export default function IntelligencePage()` |

## Direct dependencies

- `react`
- `react-router-dom`
- `lucide-react`
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/input.tsx](../../src/components/ui/input.tsx)
- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/ui/textarea.tsx](../../src/components/ui/textarea.tsx)
- [src/components/ui/select-field.tsx](../../src/components/ui/select-field.tsx)
- [src/components/ui/checkbox.tsx](../../src/components/ui/checkbox.tsx)
- [src/components/ui/tabs.tsx](../../src/components/ui/tabs.tsx)
- [src/components/ui/table.tsx](../../src/components/ui/table.tsx)
- [src/components/ui/badge.tsx](../../src/components/ui/badge.tsx)
- [src/components/ui/sheet.tsx](../../src/components/ui/sheet.tsx)
- [src/components/ui/collapsible.tsx](../../src/components/ui/collapsible.tsx)
- [src/admin/components/FeedbackNotice.tsx](../../src/admin/components/FeedbackNotice.tsx)
- [src/admin/components/Page.tsx](../../src/admin/components/Page.tsx)
- [src/admin/Dashboard.tsx](../../src/admin/Dashboard.tsx)
- [src/admin/components/useConfirmDialog.tsx](../../src/admin/components/useConfirmDialog.tsx)
- [src/admin/companies/api.ts](../../src/admin/companies/api.ts)
- [src/shared/intelligence.ts](../../src/shared/intelligence.ts)
- [src/admin/intelligence/intelligence.css](../../src/admin/intelligence/intelligence.css)

## Importing modules

- [src/admin/AdminApp.tsx](../../src/admin/AdminApp.tsx)

## Literal SQL and API references



- `/api/admin/intelligence`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
