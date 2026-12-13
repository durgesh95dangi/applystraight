# src/components/ui/sidebar.tsx

Locally owned shared UI primitive.

Source: [src/components/ui/sidebar.tsx](../../src/components/ui/sidebar.tsx). Snapshot SHA-256: `cbe3e9368251f21224df127fdaab016746db6cb56a0560f0a350f197d025038c`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| useSidebar | 46 | `function useSidebar()` |
| SidebarProvider | 55 | `function SidebarProvider({ defaultOpen = true, open: openProp, onOpenChange: setOpenProp, className, children, ...props }: React.ComponentProps&lt;"div"> & { defaultOpen?: boolean; open?: boolean; onOpenChange?: (open: boolean) => void; })` |
| handleKeyDown | 96 | `event: KeyboardEvent` |
| Sidebar | 145 | `function Sidebar({ side = "left", variant = "sidebar", collapsible = "offcanvas", className, children, ...props }: React.ComponentProps&lt;"div"> & { side?: "left" \| "right"; variant?: "sidebar" \| "floating" \| "inset"; collapsible?: "offcanvas" \| "icon" \| "none"; })` |
| SidebarTrigger | 242 | `function SidebarTrigger({ className, onClick, ...props }: React.ComponentProps&lt;typeof Button>)` |
| SidebarRail | 268 | `function SidebarRail({ className, ...props }: React.ComponentProps&lt;"button">)` |
| SidebarInset | 293 | `function SidebarInset({ className, ...props }: React.ComponentProps&lt;"main">)` |
| SidebarInput | 307 | `function SidebarInput({ className, ...props }: React.ComponentProps&lt;typeof Input>)` |
| SidebarHeader | 321 | `function SidebarHeader({ className, ...props }: React.ComponentProps&lt;"div">)` |
| SidebarFooter | 332 | `function SidebarFooter({ className, ...props }: React.ComponentProps&lt;"div">)` |
| SidebarSeparator | 343 | `function SidebarSeparator({ className, ...props }: React.ComponentProps&lt;typeof Separator>)` |
| SidebarContent | 357 | `function SidebarContent({ className, ...props }: React.ComponentProps&lt;"div">)` |
| SidebarGroup | 371 | `function SidebarGroup({ className, ...props }: React.ComponentProps&lt;"div">)` |
| SidebarGroupLabel | 382 | `function SidebarGroupLabel({ className, asChild = false, ...props }: React.ComponentProps&lt;"div"> & { asChild?: boolean })` |
| SidebarGroupAction | 403 | `function SidebarGroupAction({ className, asChild = false, ...props }: React.ComponentProps&lt;"button"> & { asChild?: boolean })` |
| SidebarGroupContent | 426 | `function SidebarGroupContent({ className, ...props }: React.ComponentProps&lt;"div">)` |
| SidebarMenu | 440 | `function SidebarMenu({ className, ...props }: React.ComponentProps&lt;"ul">)` |
| SidebarMenuItem | 451 | `function SidebarMenuItem({ className, ...props }: React.ComponentProps&lt;"li">)` |
| SidebarMenuButton | 484 | `function SidebarMenuButton({ asChild = false, isActive = false, variant = "default", size = "default", tooltip, className, ...props }: React.ComponentProps&lt;"button"> & { asChild?: boolean; isActive?: boolean; tooltip?: string \| React.ComponentProps&lt;typeof TooltipContent>; } & VariantProps&lt;typeof sidebarMenuButtonVariants>)` |
| SidebarMenuAction | 534 | `function SidebarMenuAction({ className, asChild = false, showOnHover = false, ...props }: React.ComponentProps&lt;"button"> & { asChild?: boolean; showOnHover?: boolean; })` |
| SidebarMenuBadge | 566 | `function SidebarMenuBadge({ className, ...props }: React.ComponentProps&lt;"div">)` |
| SidebarMenuSkeleton | 588 | `function SidebarMenuSkeleton({ className, showIcon = false, ...props }: React.ComponentProps&lt;"div"> & { showIcon?: boolean; })` |
| SidebarMenuSub | 616 | `function SidebarMenuSub({ className, ...props }: React.ComponentProps&lt;"ul">)` |
| SidebarMenuSubItem | 631 | `function SidebarMenuSubItem({ className, ...props }: React.ComponentProps&lt;"li">)` |
| SidebarMenuSubButton | 645 | `function SidebarMenuSubButton({ asChild = false, size = "md", isActive = false, className, ...props }: React.ComponentProps&lt;"a"> & { asChild?: boolean; size?: "sm" \| "md"; isActive?: boolean; })` |

## Direct dependencies

- `react`
- `class-variance-authority`
- [src/lib/utils.ts](../../src/lib/utils.ts)
- `lucide-react`
- `radix-ui`
- [src/hooks/use-mobile.ts](../../src/hooks/use-mobile.ts)
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/input.tsx](../../src/components/ui/input.tsx)
- [src/components/ui/separator.tsx](../../src/components/ui/separator.tsx)
- [src/components/ui/sheet.tsx](../../src/components/ui/sheet.tsx)
- [src/components/ui/skeleton.tsx](../../src/components/ui/skeleton.tsx)
- [src/components/ui/tooltip.tsx](../../src/components/ui/tooltip.tsx)

## Importing modules

- [src/admin/AdminLayout.tsx](../../src/admin/AdminLayout.tsx)
- [src/admin/components/AdminNavigation.tsx](../../src/admin/components/AdminNavigation.tsx)
- [src/admin/components/AdminSidebar.tsx](../../src/admin/components/AdminSidebar.tsx)
- [src/DesignSystem.tsx](../../src/DesignSystem.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
