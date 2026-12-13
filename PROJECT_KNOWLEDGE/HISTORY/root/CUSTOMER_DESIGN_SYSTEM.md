# Historical document: CUSTOMER_DESIGN_SYSTEM.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](CUSTOMER_DESIGN_SYSTEM.md.original.txt).

---

# Customer Design System — Step 13

The customer interface shares DirectApply’s single token source of truth in [src/theme.css](../../../src/theme.css) and local shadcn/ui New York primitives in [src/components/ui](../../../src/components/ui), without importing external UI libraries or using raw visual literals in TSX.

## Visual & Token Governance

- **Typography:** Inter exclusively via `@theme inline` (`--font-sans`, `--font-serif`, `--font-mono`). Type utility helpers (`.text-heading`, `.text-body`, `.text-label`, `.text-caption`) keep hierarchy uniform across onboarding, profile cards, and public discovery views.
- **Colors:** Semantic CSS custom properties only (`bg-background`, `bg-card`, `bg-muted`, `bg-accent`, `text-foreground`, `text-muted-foreground`, `text-primary`, `text-destructive`, `border-border`, `border-input`, `ring-ring`). Zero hex/rgb/hsl strings, zero literal palette utilities (`bg-white`, `text-gray-*`), zero `style={{}}` visual props, and zero `dark:` overrides inside customer TSX components.
- **Radii, Elevation & Layers:** Control corners use `--radius` (`10px`) / `--radius-control` (`8px`). Named z-index utilities (`z-dropdown`, `z-modal`) keep headers (`CustomerHeader`) and mobile bottom navigation (`MobileBottomNavigation`) layered consistently without arbitrary numeric `z-*` classes.
- **Touch Targets & Accessibility:** Mobile bottom navigation links enforce `min-h-12` (`48px`), primary controls and inputs enforce `min-h-11` (`44px`), checkboxes/radios in `PreferenceSelector` expose explicit `role="checkbox"` / `role="radio"` and `aria-checked`, search comboboxes expose `role="listbox"` / `role="option"` and `aria-selected`, and confirmation dialogs use shadcn `AlertDialog` with focus return and Escape dismissal.

## Reusable Customer Components (`src/components/customer/`)

| Component File | Exported Primitives | Purpose |
| --- | --- | --- |
| `CustomerNavigation.tsx` | `CustomerHeader`, `CustomerNavigation`, `DesktopNavigation`, `MobileBottomNavigation`, `CustomerLayout` | Responsive desktop top nav (`md:flex`), `<768px` fixed 5-tab mobile nav (`md:hidden`), account menu dropdown |
| `PageHeader.tsx` | `CustomerPageContainer`, `PageHeader`, `SectionHeader` | Consistent page max-width (`max-w-6xl`), single semantic `<h1>`, section subtitles/actions |
| `Controls.tsx` | `SearchInput`, `FilterChip` | Accessible search input (`searchbox` with clear button) and pressed-state filter chip buttons |
| `OnboardingControls.tsx` | `OnboardingProgress`, `SearchableCombobox`, `MultiSelect`, `PreferenceSelector` | Step progressbar (`1..6`), searchable role/location picker with custom fallback, max-item removable chips, checkbox/radio option cards |
| `Feedback.tsx` | `EmptyState`, `ErrorState`, `LoadingSkeleton`, `Avatar`, `StatusIndicator` | Standardized empty/error retry panels, skeleton placeholders, initials/image avatar, semantic status badges |
| `JobCard.tsx` | `JobCard` | Customer-facing job summary card using `CustomerPublicJob` safe projection (direct external apply link, no internal admin fields) |
| `CompanyCard.tsx` | `CompanyCard` | Customer-facing company card using `CustomerPublicCompany` safe projection |
| `ConfirmationDialog.tsx` | `ConfirmationDialog` | Shared sign-out/destructive confirmation modal built on shadcn `AlertDialog` |

## Responsive Breakpoints & Enforcement

- Verified zero horizontal overflow (`scrollWidth <= innerWidth`) across `320px`, `360px`, `768px`, `1024px`, `1440px`, and `1920px`.
- Tablet (`768px–1023px`) hides header display name text (`hidden lg:inline`) beside the user avatar so all 5 top navigation items remain single-line without horizontal overflow.
- All customer TSX files are automatically audited alongside admin components by `npm run lint` (`eslint src`, `check-design-tokens.mjs`, `tsc --noEmit`, `prettier --check`).
