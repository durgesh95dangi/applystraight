# Historical document: DESIGN_SYSTEM.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](DESIGN_SYSTEM.md.original.txt).

---

# DirectApply design system

The editable source of truth is [src/theme.css](../../../src/theme.css). The interactive reference is `/design-system`. Public pages, account/auth flows, administrator screens and portaled overlays share these tokens and the locally owned shadcn/ui components in `src/components/ui`. No new UI runtime is required.

## Token groups

| Group | Tokens and purpose |
| --- | --- |
| Surfaces | `background`, `foreground`, `card`, `card-foreground`, `popover`, `popover-foreground` |
| Interaction | `primary`, `primary-foreground`, `primary-hover`, `secondary`, `accent`, `muted` and their foreground pairs; `input`, `border`, `ring` |
| Feedback | `destructive`, `success`, `warning`, `info`, each with a foreground pair |
| Navigation | `sidebar`, `sidebar-foreground`, `sidebar-primary`, `sidebar-primary-foreground`, `sidebar-accent`, `sidebar-accent-foreground`, `sidebar-border`, `sidebar-ring` |
| Domain | `provider-lever`, `provider-ashby`, `environment-bg`, `environment-border`, `environment-text`, brand icon and info-tooltip tokens |
| Typography | Inter only via the existing Google Fonts CDN. `font-sans`, `font-serif` and `font-mono` resolve to Inter. `.text-heading`, `.text-body`, `.text-caption`, `.text-label` define named roles. |
| Shape | Base radius `0.625rem`; small, medium, large, extra-large and full aliases |
| Elevation | `shadow-xs`, `shadow-sm`, `shadow-md`, `shadow-lg`; tooltip, dropdown, panel and dialog aliases |
| Layers | dropdown 50, drawer 70, modal 80, popover 100, toast 110 |
| Motion | `duration-fast`, `duration-normal`, `ease-standard`; global reduced-motion handling |
| Layout | control height 44px, sidebar expanded 248px/collapsed 72px, drawer width, and named compatibility dimension/type/elevation tokens |

`@theme inline` maps semantic variables to Tailwind v4 utilities, including `bg-primary`, `text-success`, `border-warning/30`, `bg-overlay`, `shadow-sm` and `z-popover`. The `--adm-*` compatibility names reference the same semantic variables; they have no separate palette. Existing numbered dimension/type/elevation tokens centralize exact established geometry while preserving tested selector hooks. Add semantic aliases when extending a feature instead of introducing another local value.

The retained `art-color-*` group preserves the landing page illustration/brand palette. Its light and dark values also live in the theme file. These tokens are not a substitute for semantic component colors.

## Light and dark themes

Define the light value in `:root` and its dark counterpart in `.dark`. Components consume a semantic name and must not add `dark:bg-*`, `dark:text-*` or other local color overrides. The reference-page switch applies `.dark` to the document so portaled Radix/Base UI content participates in the same theme; leaving the page restores the prior theme.

Use foreground/background pairs together. Feedback variants use a tinted semantic surface and semantic text. Destructive buttons use `destructive-foreground`. White information tooltips are an intentional product choice in both themes, with their own foreground pair. Check AA text contrast and distinguish focus, error and status without relying on color alone.

## Shared components

Use `Button`, `Badge`, `Alert`, `Input`, `Textarea`, `Select`/`SelectField`, `Checkbox`, `Switch`, `RadioGroup`, `Tabs`, `Dialog`, `AlertDialog`, `Sheet`, `Popover`, `DropdownMenu`, `Tooltip`, `Card`, `Table`, `Avatar`, `Breadcrumb`, `Collapsible`, `Skeleton`, `Separator`, `Empty` and `Sidebar` from `@/components/ui`. They wrap the installed Radix primitives; Tooltip retains the previously selected shadcn Base UI composition.

`Button` supports default/secondary/outline/ghost/destructive/link variants and existing sizes. `loading` disables the control, sets `aria-busy`, and renders a spinner for native button content. A slotted link preserves the single-child Slot contract. Badge and Alert add success/warning/info variants. Keep visible labels and accessible names on icon controls.

Administrator compositions live under `src/admin/components`: `AdminHeading`, `AdminPageHeader`, `SectionCard`, `EmptyState`, `ErrorState`, `StatusBadge`, `RowActions`, `InfoTip`, `FeedbackNotice`, `RecordDetails`, and the confirmation-dialog hook. Shared page/card explanatory subtitles live in gray info-icon tooltips; errors, live status, record values and field instructions remain readable content. Tooltips are keyboard accessible, white, fixed-width and use 12px Inter.

Place table search at the left and collect table actions on the right using `.adm-list-toolbar`, `.adm-list-search`, `.adm-table-actions` and `.adm-table-filters`. Keep pagination separate. Actions inside record rows stay in their action column. Preserve spacing and selector hooks when composing layouts through Tailwind utilities or `@apply`.

## Adding tokens and variants

1. Choose a semantic token name and add its light/dark values to the theme file.
2. Map it through `@theme inline` when a Tailwind utility is needed.
3. Add reusable states/variants through `cva` and merge consumer classes with `cn()`.
4. Demonstrate it on `/design-system`, including disabled/loading/error and keyboard focus where relevant.
5. Run lint, build, and the affected browser tests. Inspect light/dark views and the real feature screen.

Do:

```tsx
<Button variant="destructive" loading={saving}>Delete company</Button>
<Badge variant="success">Connected</Badge>
<Alert variant="warning">Review this record.</Alert>
```

Do not add literal palette classes, component `dark:` color overrides, hex/rgb/hsl colors outside the theme file, visual inline styles, or unexplained arbitrary Tailwind values. Structural Radix/Base UI state/slot selectors and runtime geometry need an explicit `Design-system justification:` comment. Use named utilities for fixed values (`z-popover`, `min-w-32`, `max-w-dialog`). Media-query breakpoints remain structural CSS constants because custom properties cannot be used in ordinary media conditions.

## Enforcement and verification

`npm run lint` runs the existing administrator AST audit, ESLint flat-config AST rules, the CSS token audit, TypeScript checks and Prettier. The Tailwind Prettier plugin reads `src/theme.css` and sorts `cn`/`cva` class strings. The existing Inter-only and shared-control restrictions remain enforced, with explicit allowance for the verified Inter font-token aliases.

`npm run ui:check` also audits every application TSX file outside `src/components/ui`, covering public, authentication and customer pages as well as administration. Native semantic layout elements remain valid; interactive primitives must compose the shared UI library. The completion evidence is in [QA_REPORT_DESIGN_SYSTEM.md](../../QA-REPORTS/HISTORICAL/root/QA_REPORT_DESIGN_SYSTEM.md).

`eslint.config.js` rejects visual `style` attributes, literal palette classes/colors, local dark color overrides and unjustified arbitrary sizing/spacing. `scripts/check-design-tokens.mjs` rejects color literals outside the theme CSS and local literal token definitions. Existing `.adm-header`, `.adm-sidebar`, `.adm-shell`, `.adm-stat`, `.adm-stat-value`, `.adm-badge`, `.adm-list-toolbar`, `.cmp-pagination` and ATS feedback hooks remain in the DOM. API contracts, query names, authentication and job-processing behavior are unchanged.

The CSS audit also rejects literal dimensions (including values mixed with `var()`), line heights, font weights, layer values and undefined token references. Media-query breakpoints, percentages, zero and intrinsic grid tracks remain structural CSS. Base UI's `--available-width` is the documented runtime geometry exception. A fallback does not make an undefined theme token valid.

Spacing uses `--space-unit` with `--space-section`, `--space-field` and `--space-inline` roles; Tailwind's spacing scale resolves from the same unit. Typography uses the central `--line-height-*`, `--weight-*`, `--type-metric` and `--tracking-metric` tokens. Picker, description, table and viewport bounds have named tokens. `/design-system` demonstrates the workspace foundations alongside the shared components.

Job Intelligence registries show five key data columns and one Details action. Complete record fields and configuration actions remain in shared Sheet components. The overview shows four primary metrics and an explicit operational-statistics disclosure; its settings use three desktop columns, two on medium screens and one on mobile.
