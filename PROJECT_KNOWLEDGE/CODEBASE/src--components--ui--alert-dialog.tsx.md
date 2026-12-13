# src/components/ui/alert-dialog.tsx

Locally owned shared UI primitive.

Source: [src/components/ui/alert-dialog.tsx](../../src/components/ui/alert-dialog.tsx). Snapshot SHA-256: `430e101d33747de6646ffa941888a26878d83a9a5936e65a69b9eb42e195a23d`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| AlertDialog | 11 | `function AlertDialog({ ...props }: React.ComponentProps&lt;typeof AlertDialogPrimitive.Root>)` |
| AlertDialogTrigger | 17 | `function AlertDialogTrigger({ ...props }: React.ComponentProps&lt;typeof AlertDialogPrimitive.Trigger>)` |
| AlertDialogPortal | 25 | `function AlertDialogPortal({ ...props }: React.ComponentProps&lt;typeof AlertDialogPrimitive.Portal>)` |
| AlertDialogOverlay | 33 | `function AlertDialogOverlay({ className, ...props }: React.ComponentProps&lt;typeof AlertDialogPrimitive.Overlay>)` |
| AlertDialogContent | 49 | `function AlertDialogContent({ className, size = "default", overlayClassName, ...props }: React.ComponentProps&lt;typeof AlertDialogPrimitive.Content> & { size?: "default" \| "sm"; overlayClassName?: string; })` |
| AlertDialogHeader | 74 | `function AlertDialogHeader({ className, ...props }: React.ComponentProps&lt;"div">)` |
| AlertDialogFooter | 90 | `function AlertDialogFooter({ className, ...props }: React.ComponentProps&lt;"div">)` |
| AlertDialogTitle | 106 | `function AlertDialogTitle({ className, ...props }: React.ComponentProps&lt;typeof AlertDialogPrimitive.Title>)` |
| AlertDialogDescription | 122 | `function AlertDialogDescription({ className, ...props }: React.ComponentProps&lt;typeof AlertDialogPrimitive.Description>)` |
| AlertDialogMedia | 135 | `function AlertDialogMedia({ className, ...props }: React.ComponentProps&lt;"div">)` |
| AlertDialogAction | 151 | `function AlertDialogAction({ className, variant = "default", size = "default", ...props }: React.ComponentProps&lt;typeof AlertDialogPrimitive.Action> & Pick&lt;React.ComponentProps&lt;typeof Button>, "variant" \| "size">)` |
| AlertDialogCancel | 169 | `function AlertDialogCancel({ className, variant = "outline", size = "default", ...props }: React.ComponentProps&lt;typeof AlertDialogPrimitive.Cancel> & Pick&lt;React.ComponentProps&lt;typeof Button>, "variant" \| "size">)` |

## Direct dependencies

- `react`
- [src/lib/utils.ts](../../src/lib/utils.ts)
- `radix-ui`
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)

## Importing modules

- [src/admin/ats/BoardWorkspace.tsx](../../src/admin/ats/BoardWorkspace.tsx)
- [src/admin/companies/components.tsx](../../src/admin/companies/components.tsx)
- [src/admin/components/useConfirmDialog.tsx](../../src/admin/components/useConfirmDialog.tsx)
- [src/components/customer/ConfirmationDialog.tsx](../../src/components/customer/ConfirmationDialog.tsx)
- [src/DesignSystem.tsx](../../src/DesignSystem.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
