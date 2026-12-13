# Historical document: docs/DESIGN_SYSTEM.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](DESIGN_SYSTEM.md.original.txt).

---

# DirectApply UI design system

The project uses Tailwind CSS v4 and locally owned shadcn/ui components. DirectApply's theme takes precedence over registry defaults. Add reusable UI primitives under `src/components/ui`; compose them into application features under `src/admin`. Keep business rules out of the shared UI library.

## Source of truth

- `src/theme.css`: public brand tokens, admin light/dark tokens, Tailwind mappings, typography, sizes and shadows. Admin portals receive `adm-theme` so dropdowns, sheets, dialogs and overlays use the same theme as the page.
- `src/components/ui`: shadcn/ui New York components from the official registry, with local adaptations for form serialization, desktop density and existing layout containers.
- `src/admin/desktop.css`: shared desktop composition and density. Feature styles reference theme variables rather than defining new colors.

## Visual rules

| Element | DirectApply rule |
| --- | --- |
| Typeface | Inter only, loaded through Google Fonts CDN; Tailwind sans/serif/mono tokens all resolve to Inter |
| Palette | Forest green actions, muted green-gray surfaces, explicit semantic danger/success/warning tokens |
| Main controls | 44px minimum height; 7px control radius |
| Menu options | 36px minimum height; 14px text; visible focus/selected/disabled states |
| Sidebar | 248px expanded, 72px collapsed; centered 44px icon targets, 19px navigation icons |
| Filter panel | 420px right sheet with scrollable body and persistent action footer |
| Spacing | Prefer 4px increments: 8, 12, 16, 20, 24 and 32px |
| Text | 13–14px controls/table content, clear page/section headings; wrap long source content |
| Accessibility | Named controls, visible keyboard focus, Escape and focus return, label associations, correct table/tab semantics, reduced-motion support |

## Component selection

| Need | Shared component |
| --- | --- |
| Form dropdown | `SelectField` / `SelectOption`, composing shadcn `Select` |
| Row/account/export actions | `DropdownMenu` |
| Right filter panel | `Sheet` |
| Form or operation dialog | `Dialog`; irreversible/status confirmation uses `AlertDialog` |
| Navigation | `Sidebar`, `SidebarMenuButton`, `Tooltip`, `Breadcrumb` |
| Forms | `Button`, `Input`, `Textarea`, `Label`, `Checkbox` |
| Data/state | `Table`, `Tabs`, `Badge`, `Card`, `Skeleton`, `Alert`, `Empty`, `Collapsible` |
| Authentication | `AuthCard` composes shadcn Card/Header/Content/Footer into one centered branded card; `PasswordInput` uses Input/Label/Button with an independent visibility toggle |

Login, signup, email recovery and administrator login share the centered authentication card and subtle square-pattern background. They use the existing Inter font, theme colors and 44px controls. Labels remain associated with their inputs independently of password visibility buttons. Signup retains the required name and confirmation fields; the existing email/password authentication and verification flow stays active.

`SelectField` preserves empty values for “All”/“Not specified,” default and controlled values, disabled fields, required validation, form reset and submitted `FormData`. The visible dropdown is shadcn Select; its internal form controls are implementation details. Use `onValueChange` rather than a native select change event. Long option lists use the shared scrollable Select content and keyboard typeahead. Keep required validation and submitted values independent of display labels.

Semantic content/layout elements such as forms, fieldsets, headings, paragraphs, lists and router links remain ordinary HTML/React. They compose shared UI components; they do not need cosmetic wrappers.

## Enforcement and verification

`npm run ui:check` audits every admin TSX component for plain UI controls, direct Radix imports, native dropdown imports and feature CSS colors that bypass `src/theme.css`. It runs as part of `npm run lint`.

Run desktop interaction tests after shared UI changes. Verify keyboard dropdown use inside a sheet, form submission/reset, collapsed navigation and dark-mode text contrast. Screenshots from isolated acceptance tests are stored in `qa/evidence/shadcn-ui`; their fixture counts are not the live QA database totals.

Official component contracts: [shadcn Select](https://ui.shadcn.com/docs/components/radix/select), [Dropdown Menu](https://ui.shadcn.com/docs/components/radix/dropdown-menu), [Sidebar](https://ui.shadcn.com/docs/components/radix/sidebar). This project owns the copied source and customizes its appearance through the shared theme.

## Desktop list and detail hierarchy

Keep registry tables to four or five key data columns and one final action column. Merge selection into the record identity cell. Use a single row menu or Details button; keep editing, publishing, diagnostics, source fields and timestamps in the existing detail page or a shared shadcn Sheet. Do not hide columns with CSS while leaving redundant content in the DOM. Comparison tables inside a detail view can use their own structure.

Use 16px vertical and 20px horizontal cell padding, wrapping content, bounded scroll containers and consistent 24px section gaps. Show four primary summary metrics; expose additional operational statistics through a details view or an explicit disclosure. Settings fields use a three-column desktop grid. Long normalization navigation wraps so every workspace remains visible.

Company and job records retain dedicated details routes. Operational metric records use `RecordDetails`, composed from shadcn Sheet, with Escape dismissal and trigger focus return. Account, audit and synchronization detail views replace the corresponding list while open. Existing APIs and authorization still determine the data available to each view.

Admin spacing checks also compare sibling field and tab rectangles at 1280, 1440 and 1920px. Public form direction must not leak into inline administrator filters. Company and job tabs use automatic height and wrap into additional rows; definition-list values stay below their labels in job detail grids. Keep required-field indicators inline and text areas at least 112px tall.

Dashboard card subtitles live in named info tooltips beside the title. Tooltip triggers support hover and keyboard focus, with Escape dismissal. Metric navigation remains a separate link so no interactive elements are nested. Dashboard content uses two equal columns with stretched cards; each row matches the height of its tallest card without fixed content heights.

The dashboard's **Jobs explored · last 24 hr** KPI counts unique stored job records with `first_seen_at` between database `now() - interval '24 hours'` and `now()`. It includes ATS imports and manually created jobs. Reimports, updates and renewed observations of older records do not count as new discoveries. This rolling window differs from the calendar-day “Newly discovered today” metric. The administrator dashboard and job summary APIs return the count as `jobs.discovered_24h` / `summary.discovered_24h`. Existing discovery timestamps and indexes are reused; no database migration is needed.

Filled info icons use the shared `--info-icon-fill` gray token, with separate light/dark values and a contrasting inner glyph. Tooltips remain composed from the shared shadcn Tooltip components.

Nested ATS/company summary grids now have an explicit 24px gap before the following section card. Desktop acceptance checks measure this separation alongside field/tab collision checks. Company daily schedules use three-column form fields with 24px gaps and remain inside the existing shadcn Card, Checkbox, Select and Input system.
