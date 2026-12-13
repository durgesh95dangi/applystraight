# src/components/ui/sheet.tsx

Locally owned shared UI primitive.

Source: [src/components/ui/sheet.tsx](../../src/components/ui/sheet.tsx). Snapshot SHA-256: `56c682262c8c95d1d2f7531f017cdbd394aaf3fb58d167fa514dfd5dc1f35b01`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| Sheet | 10 | `function Sheet({ ...props }: React.ComponentProps&lt;typeof SheetPrimitive.Root>)` |
| SheetTrigger | 14 | `function SheetTrigger({ ...props }: React.ComponentProps&lt;typeof SheetPrimitive.Trigger>)` |
| SheetClose | 20 | `function SheetClose({ ...props }: React.ComponentProps&lt;typeof SheetPrimitive.Close>)` |
| SheetPortal | 26 | `function SheetPortal({ ...props }: React.ComponentProps&lt;typeof SheetPrimitive.Portal>)` |
| SheetOverlay | 32 | `function SheetOverlay({ className, ...props }: React.ComponentProps&lt;typeof SheetPrimitive.Overlay>)` |
| SheetContent | 48 | `function SheetContent({ className, children, side = "right", showCloseButton = true, overlayClassName, ...props }: React.ComponentProps&lt;typeof SheetPrimitive.Content> & { side?: "top" \| "right" \| "bottom" \| "left"; showCloseButton?: boolean; overlayClassName?: string; })` |
| SheetHeader | 91 | `function SheetHeader({ className, ...props }: React.ComponentProps&lt;"div">)` |
| SheetFooter | 101 | `function SheetFooter({ className, ...props }: React.ComponentProps&lt;"div">)` |
| SheetTitle | 111 | `function SheetTitle({ className, ...props }: React.ComponentProps&lt;typeof SheetPrimitive.Title>)` |
| SheetDescription | 124 | `function SheetDescription({ className, ...props }: React.ComponentProps&lt;typeof SheetPrimitive.Description>)` |

## Direct dependencies

- `react`
- [src/lib/utils.ts](../../src/lib/utils.ts)
- `lucide-react`
- `radix-ui`

## Importing modules

- [src/admin/AdminLayout.tsx](../../src/admin/AdminLayout.tsx)
- [src/admin/components/AdminHeader.tsx](../../src/admin/components/AdminHeader.tsx)
- [src/admin/components/AdminSidebar.tsx](../../src/admin/components/AdminSidebar.tsx)
- [src/admin/components/FilterDrawer.tsx](../../src/admin/components/FilterDrawer.tsx)
- [src/admin/components/RecordDetails.tsx](../../src/admin/components/RecordDetails.tsx)
- [src/admin/intelligence/IntelligencePage.tsx](../../src/admin/intelligence/IntelligencePage.tsx)
- [src/components/ui/sidebar.tsx](../../src/components/ui/sidebar.tsx)
- [src/customer/CompaniesPages.tsx](../../src/customer/CompaniesPages.tsx)
- [src/customer/ExplorePage.tsx](../../src/customer/ExplorePage.tsx)
- [src/customer/JobDetailsOverlay.tsx](../../src/customer/JobDetailsOverlay.tsx)
- [src/DesignSystem.tsx](../../src/DesignSystem.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
