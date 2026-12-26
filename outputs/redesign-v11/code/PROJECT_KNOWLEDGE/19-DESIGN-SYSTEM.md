# Design system and interface conventions

The editable source of truth is [src/theme.css](../src/theme.css); /design-system is the interactive reference. Tailwind 4 maps semantic variables; locally owned shadcn components live in src/components/ui. Public/auth/admin/customer controls compose these primitives. Administrator desktop density and customer mobile layouts share Satoshi (Fontshare CDN), the semantic type scale, color tokens, accessible focus and semantic controls. Monospaced values retain the system monospace stack.

## Foundations and components

- `--font-family-sans` is the shared Satoshi family token used by the sans and serif aliases. Satoshi (Indian Type Foundry, ITF Free Font License) loads from the Fontshare CDN: `index.html` preconnects to api/cdn.fontshare.com and links `https://api.fontshare.com/v2/css?f[]=satoshi@1,2&display=swap` (variable upright and italic, weights 300-900; Fontshare declares the family as `Satoshi`). The stack is `"Satoshi"`, then system sans. The CSP in `public/_headers` allows `https://api.fontshare.com` in style-src and `https://cdn.fontshare.com` in font-src. Durga chose the CDN over self-hosting on 11 Dec 2026; if the CDN is unreachable the system sans stack is used. Monospaced values use the system monospace stack.
- Type scale tokens (`src/theme.css`), each with `--font-size-*`, `--line-height-*` and `--letter-spacing-*`, and a Tailwind utility `text-<step>`:

  | Step | Size | Line height | Tracking | Use |
  | --- | --- | --- | --- | --- |
  | display | clamp(40px, 4.1vw, 60px) | 1.08 | -0.03em | Marketing hero |
  | h1 | 36px | 1.15 | -0.025em | Page titles (desktop) |
  | h2 | 28px | 1.2 | -0.02em | Page titles (mobile), large metrics |
  | h3 | 22px | 1.25 | -0.015em | Panel and dialog titles |
  | h4 | 18px | 1.3 | -0.01em | Card titles |
  | h5 | 16px | 1.4 | -0.005em | Section headings in dense admin views |
  | body-lg | 16px | 1.6 | 0 | Default body, reading text |
  | body | 14px | 1.55 | 0 | Interface text, tables, forms |
  | small | 13px | 1.5 | 0 | Secondary details |
  | caption | 12px | 1.45 | +0.01em | Hints, timestamps |
  | overline | 11px | 1.4 | +0.08em | Uppercase labels, eyebrows |

- Tailwind `text-xs/sm/base/lg/xl/2xl/3xl` resolve to caption/body/body-lg/h4/h3/h2/h1, and `tracking-tight` resolves to the h2 tracking token, so existing markup follows the scale. Legacy `text-heading` and `text-label` utilities map to h2 and body.
- Numbers: tables, `time`, `data` and `output` use `--font-numeric-table` (tabular numerals); `text-numeric` applies it elsewhere. `text-metric` uses `--type-metric` with `--line-height-metric` and `--tracking-metric`.
- Component CSS must use the `--font-size-*`, `--line-height-*` and `--letter-spacing-*` tokens. The remaining `--type-size-*` tokens are only for the logo wordmarks and decorative landing illustrations. `scripts/check-admin-ui.mjs` requires a Satoshi family first in `--font-family-sans`.
- Colors are semantic foreground/background/card/popover/primary/secondary/muted/accent/destructive/success/warning/info, including sidebar/provider/environment tokens. Light/dark values belong in theme.css, not component dark-color overrides.
- Spacing uses --space-unit and section/field/inline roles; existing numbered compatibility dimensions preserve measured geometry. Typography uses central line-height/weight/metric tokens. Radius/shadow/layer/motion scales live in the theme.
- Button, Input, Textarea, Label, SelectField, Checkbox, Tabs, Card, Table, Dialog, AlertDialog, Sheet, DropdownMenu, Tooltip, Skeleton, Empty, Sidebar and other owned primitives provide states/behavior.
- Admin compositions: Page, SectionCard, InfoTip, FeedbackNotice, RecordDetails, RowActions and confirmation hooks. Customer compositions include navigation, job/company cards, search/filter/onboarding controls and Feedback states.
- Use semantic headings, labelled controls, visible keyboard focus, Escape dismissal/focus return and reduced-motion support. Existing tests measure selected touch targets/contrast; they do not prove complete WCAG conformance.

## Layout policy

Administrator registries emphasize four/five key data columns plus one final action, with full details in dedicated routes/shared Sheets. Search is left; filters/actions group right. Job Intelligence now uses a tabbed primary workspace, detail sheets, four primary metrics plus operational disclosure, and three desktop settings columns that reduce responsively. Tables have bounded scroll/wrapping; do not duplicate hidden data in the DOM to fake compliance.

Customer discovery uses one full-width job row per result across desktop, tablet and mobile. The logo sits beside the job title and company name. Location appears with employment and workplace tags. View details and Apply are at the top right on wide cards and below the excerpt on narrow cards. Salary is omitted from listing cards. Header search feeds the same URL-backed Explore query. Desktop uses one compact Filter button with cascading category submenus and searchable large option lists, plus a separate sort dropdown. Both controls align with the heading and subtitle in one desktop row. At smaller widths the Filter button sits below the heading. Mobile retains its filter sheet and uses compact multi-select dropdowns with search where needed. Filter and the desktop sort dropdown share a white field surface, control height, radius and text size. Both use shadow-free triggers. The sort dropdown exposes its name to screen readers and displays the selected order. The signed-in account dropdown has a visible chevron beside the customer name. Personalized matches and remaining search results share the same row layout. Breakpoints are actual CSS/Tailwind conditions rather than an invented new grid system; inspect desktop.css, intelligence.css and customer component classes before modifying behavior. Jobs and Companies header menu links are removed; job and company routes remain reachable through their associated content.

The admin account menu is shown in the page header; the sidebar and mobile navigation drawer keep their space for branding and navigation only.

## Pages before sign-in

Everything a visitor reads before signing up follows [marketing-site/DESIGN.md](../marketing-site/DESIGN.md) (v11), not the app's look. The homepage uses `marketing-site/styles.css`; the server's pages add `marketing-site/pages.css`. Pricing, the policies and job pages are app screens: `CustomerLayout` adds `.public-site` to them while nobody is signed in. Its token values are in `src/theme.css` and its layout rules in `src/public-pages.css`, which also loads Zodiak from the Fontshare CDN. A colour changed in `styles.css` must be changed under `.public-site` too. Raise the `?v=` number on the two css links (`marketing-site/index.html`, `seo-html.ts`) with every css change.

## Enforcement

npm run ui:check audits both administrator and all application TSX outside shared primitives. ESLint rejects literal palette classes, visual style attributes, local dark-color overrides, unjustified arbitrary classes and numeric duration/layer utilities. check-design-tokens rejects external raw dimensions, typography/layers, mixed raw-plus-variable values, local literal token definitions and undefined tokens. Structural breakpoint constants, intrinsic tracks, percentages and zero remain valid.

The [screen index](SCREENSHOTS/00-INDEX.md) identifies route, role, viewport and capture date. Images use an isolated synthetic database and dedicated QA accounts, not production customer information.

## Shared visual direction

[The TailAdmin CRM reference](https://react-demo.tailadmin.com/crm) uses a quiet canvas, legible metric values, and clearly bounded panels. [The Kivo reference](https://nextjs-project-management-dashboard-kivo.shadcnadmin.com/?ref=shadcnuikit) uses a compact workspace header and distinct active navigation. DirectApply applies those patterns with its own evergreen action color, neutral surfaces, and Satoshi typography.

Use the default bordered card for content, the interactive variant for job and company cards, and the elevated variant for surfaces that need extra separation. Use the shared page title treatment for both applications. Keep the Explore heading and compact filter controls on the page canvas without an enclosing white card, and keep the results summary next to listings. Give names room to wrap on smaller cards. Use the compact admin sidebar for navigation, with grouped labels and an active state that remains legible when collapsed; keep account identity in the page header instead of repeating it at the sidebar bottom.

## Customer job cards and details panel

Use the shared Card, Badge and Button components for listing tiles. Employment, workplace and seniority use distinct semantic badge variants. Use the shared Sheet for inline detail navigation, with a persistent close control, an independent scroll area and focus returned to the trigger.
