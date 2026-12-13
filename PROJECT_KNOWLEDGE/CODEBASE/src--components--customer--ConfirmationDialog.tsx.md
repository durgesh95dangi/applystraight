# src/components/customer/ConfirmationDialog.tsx

Implementation module in src/components/customer.

Source: [src/components/customer/ConfirmationDialog.tsx](../../src/components/customer/ConfirmationDialog.tsx). Snapshot SHA-256: `877e19e3bc6d550802ee1494e9ceff44e46a5ff785697d64f25817dd70e99114`.

## Exports

- `ConfirmationDialog`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| ConfirmationDialog | 13 | `export function ConfirmationDialog({ open, onOpenChange, title, description, confirmLabel = "Confirm", cancelLabel = "Cancel", destructive = false, busy = false, onConfirm, }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; description: string; confirmLabel?: string; cancelLabel?: string; destructive?: boolean; busy?: boolean; onConfirm: () => void; })` |

## Direct dependencies

- [src/components/ui/alert-dialog.tsx](../../src/components/ui/alert-dialog.tsx)
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)

## Importing modules

- [src/customer/ProfilePages.tsx](../../src/customer/ProfilePages.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
