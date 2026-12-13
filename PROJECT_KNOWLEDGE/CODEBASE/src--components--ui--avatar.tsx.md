# src/components/ui/avatar.tsx

Locally owned shared UI primitive.

Source: [src/components/ui/avatar.tsx](../../src/components/ui/avatar.tsx). Snapshot SHA-256: `a0fdd69f540d873cd7c2e5e53b10d357eb7b24b44dddf8609eb14f73030ef0bd`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| Avatar | 9 | `function Avatar({ className, size = "default", ...props }: React.ComponentProps&lt;typeof AvatarPrimitive.Root> & { size?: "default" \| "sm" \| "lg"; })` |
| AvatarImage | 29 | `function AvatarImage({ className, ...props }: React.ComponentProps&lt;typeof AvatarPrimitive.Image>)` |
| AvatarFallback | 42 | `function AvatarFallback({ className, ...props }: React.ComponentProps&lt;typeof AvatarPrimitive.Fallback>)` |
| AvatarBadge | 58 | `function AvatarBadge({ className, ...props }: React.ComponentProps&lt;"span">)` |
| AvatarGroup | 74 | `function AvatarGroup({ className, ...props }: React.ComponentProps&lt;"div">)` |
| AvatarGroupCount | 87 | `function AvatarGroupCount({ className, ...props }: React.ComponentProps&lt;"div">)` |

## Direct dependencies

- `react`
- [src/lib/utils.ts](../../src/lib/utils.ts)
- `radix-ui`

## Importing modules

- [src/admin/components/AdminAccountMenu.tsx](../../src/admin/components/AdminAccountMenu.tsx)
- [src/components/customer/Feedback.tsx](../../src/components/customer/Feedback.tsx)
- [src/DesignSystem.tsx](../../src/DesignSystem.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
