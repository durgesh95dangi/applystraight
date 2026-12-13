# src/components/ui/dialog.tsx

Locally owned shared UI primitive.

Source: [src/components/ui/dialog.tsx](../../src/components/ui/dialog.tsx). Snapshot SHA-256: `ddaa20105ff307deeb50481ea8177e0ac396c14e3e85455659b278ae57868c40`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| Dialog | 12 | `function Dialog({ ...props }: React.ComponentProps&lt;typeof DialogPrimitive.Root>)` |
| DialogTrigger | 18 | `function DialogTrigger({ ...props }: React.ComponentProps&lt;typeof DialogPrimitive.Trigger>)` |
| DialogPortal | 24 | `function DialogPortal({ ...props }: React.ComponentProps&lt;typeof DialogPrimitive.Portal>)` |
| DialogClose | 30 | `function DialogClose({ ...props }: React.ComponentProps&lt;typeof DialogPrimitive.Close>)` |
| DialogOverlay | 36 | `function DialogOverlay({ className, ...props }: React.ComponentProps&lt;typeof DialogPrimitive.Overlay>)` |
| DialogContent | 52 | `function DialogContent({ className, children, showCloseButton = true, overlayClassName, ...props }: React.ComponentProps&lt;typeof DialogPrimitive.Content> & { showCloseButton?: boolean; overlayClassName?: string; })` |
| DialogHeader | 88 | `function DialogHeader({ className, ...props }: React.ComponentProps&lt;"div">)` |
| DialogFooter | 98 | `function DialogFooter({ className, showCloseButton = false, children, ...props }: React.ComponentProps&lt;"div"> & { showCloseButton?: boolean; })` |
| DialogTitle | 125 | `function DialogTitle({ className, ...props }: React.ComponentProps&lt;typeof DialogPrimitive.Title>)` |
| DialogDescription | 138 | `function DialogDescription({ className, ...props }: React.ComponentProps&lt;typeof DialogPrimitive.Description>)` |

## Direct dependencies

- `react`
- [src/lib/utils.ts](../../src/lib/utils.ts)
- `lucide-react`
- `radix-ui`
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)

## Importing modules

- [src/admin/ats/BoardForm.tsx](../../src/admin/ats/BoardForm.tsx)
- [src/admin/ats/ExtractionDialog.tsx](../../src/admin/ats/ExtractionDialog.tsx)
- [src/admin/companies/CompanyBulkActions.tsx](../../src/admin/companies/CompanyBulkActions.tsx)
- [src/admin/jobs/Ingestion.tsx](../../src/admin/jobs/Ingestion.tsx)
- [src/admin/jobs/JobControls.tsx](../../src/admin/jobs/JobControls.tsx)
- [src/customer/JobDetailPage.tsx](../../src/customer/JobDetailPage.tsx)
- [src/DesignSystem.tsx](../../src/DesignSystem.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
