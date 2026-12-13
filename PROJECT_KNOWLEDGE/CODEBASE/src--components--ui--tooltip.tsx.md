# src/components/ui/tooltip.tsx

Locally owned shared UI primitive.

Source: [src/components/ui/tooltip.tsx](../../src/components/ui/tooltip.tsx). Snapshot SHA-256: `84aa95069ef85bc7b4101f78457c963b0763403a8d01449aae48ade93998ee20`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| TooltipProvider | 9 | `function TooltipProvider({ delay = 0, ...props }: TooltipPrimitive.Provider.Props)` |
| Tooltip | 15 | `function Tooltip(props: TooltipPrimitive.Root.Props)` |
| TooltipTrigger | 18 | `function TooltipTrigger(props: TooltipPrimitive.Trigger.Props)` |
| TooltipContent | 21 | `function TooltipContent({ className, side = "top", sideOffset = 4, align = "center", alignOffset = 0, collisionPadding = 16, children, ...props }: TooltipPrimitive.Popup.Props & Pick&lt; TooltipPrimitive.Positioner.Props, "side" \| "sideOffset" \| "align" \| "alignOffset" \| "collisionPadding" >)` |

## Direct dependencies

- `@base-ui/react/tooltip`
- [src/lib/utils.ts](../../src/lib/utils.ts)

## Importing modules

- [src/admin/components/InfoTip.tsx](../../src/admin/components/InfoTip.tsx)
- [src/components/ui/sidebar.tsx](../../src/components/ui/sidebar.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
