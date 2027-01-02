# Design system and interface conventions

One design system covers the whole product: public pages, quiz, sign-in, signed-in pages, payment screens and admin (Durga, 24 Dec 2026). The editable source of truth is [src/theme.css](../src/theme.css). `/design-system` is the live reference, with every control in every state. Shared components live in `src/components/ui`; pages compose them and don't restyle them. The homepage and the server's pages use the same values in [marketing-site/styles.css](../marketing-site/styles.css); its spec is [marketing-site/DESIGN.md](../marketing-site/DESIGN.md).

## Foundations

- Fonts, all open source, from Google Fonts (`@font-face` in `src/theme.css`, `fonts.gstatic.com` allowed in `public/_headers`): Instrument Sans for text (`--font-family-sans`), Familjen Grotesk for page titles and big numbers (`--font-family-display`), Space Mono for small labels, table headings and badges (`--font-family-mono`).
- Page titles use the `page-title` utility: display font, bold, uppercase. Text links use the `link` utility.
- Colors are semantic tokens. The main ones:

  | Token | Value | Use |
  | --- | --- | --- |
  | `--background` | `#e8e8e2` | page |
  | `--card`, `--popover` | white | cards, menus, **filter and outlined buttons** |
  | `--search-surface` | `#f3f3f0` | **search boxes** (Durga, 24 Dec 2026) |
  | `--foreground`, `--line` | `#05291c` | text, 1px card lines |
  | `--action` | `#a3f53d` | the main button; one per view where possible |
  | `--primary` | `#0b7540` | links, focus, checked boxes |
  | `--accent` | `#cdebc0` | chosen, hover on quiet items |
  | `--press` | `#a8e6bf` | pressed |
  | `--band` | `#05291c` | footer and admin sidebar |

- Shape: corners 3-4px, cards 0px, no shadows. Avatars, radios and switches are round.
- Type scale (each step has size, line height and tracking tokens and a `text-<step>` utility): h1 38px, h2 28px, h3 22px, h4 18px, h5 16px, body-lg 16px, body 15px, small 14px, caption 13px, overline 12px. Public pages and the quiz (`.public-site`, `.public-flow`) read larger: body 17px, body-lg 18px, caption 15px.
- Tailwind `text-xs/sm/base/lg/xl/2xl/3xl` resolve to caption/body/body-lg/h4/h3/h2/h1.

## Borders (29 December 2026)

Every border is a light grey-green made from the primary colour (Durga: "a light grey ... from the primary colour"). Three tokens in `src/theme.css`, mixed from `--primary` with the page colours, so a new primary changes every border:

| Token | Tailwind | Recipe (light) | Value (light / dark) | Contrast on white card / page | Use for |
|---|---|---|---|---|---|
| `--border-subtle` | `border-border-subtle` | 10% primary + background | #d2ddd2 / #194030 | 1.40:1 / 1.14:1 | Row dividers inside tables and lists |
| `--border` | `border` (default), `border-border`, `border-line` | 18% primary + background | #c0d3c5 / #2c5643 | 1.57:1 / 1.27:1 | Cards, stat tiles, panels, tables, badges, menus, dialogs, outline buttons, dividers, sidebar and top bar lines |
| `--border-strong` | `border-border-strong`, `border-input` | 35% primary + (45% foreground + background) | #58886f / #80a38f | 4.07:1 / 3.31:1 | Fields, selects, checkboxes, radios, switches: the edge that shows where a control is, which needs at least 3:1 (WCAG 1.4.11) |

- `--line` (the old ink line) and `--input` are kept as aliases of `--border` and `--border-strong`, so existing `border-line` and `border-input` classes follow the tokens.
- States use colour, not ink: hover on a field or a choice turns the edge `--primary`; chosen cards and choices use `border-primary`; keyboard focus keeps the `--ring` outline. The outline button still fills with ink (`bg-foreground`) on hover.
- Decorative borders (cards, tables) are lighter than 3:1 on purpose: they separate areas and are not the only way to find a control.
- Dark theme uses the same recipe on the dark background (24% for `--border`).
- **Enforced**: `scripts/check-design-tokens.mjs` (run by `npm run lint`) refuses, in admin and customer code alike, any CSS `border*`, `outline*` or `column-rule` colour that uses the ink (`--foreground`, `--band`, `--primary-hover`, black…) and any `border-`/`divide-`/`outline-` class with `foreground`, `black`, `band` or a hex colour. Literal colours outside theme.css were already refused.

## States, the same for every control

| State | Look |
| --- | --- |
| Hover | mouse only. Main button darker lime, outlined button turns ink, fields get an ink line |
| Pressed | one step darker, or `--press` |
| Keyboard focus | one green outline for everything, set once in `theme.css`. Don't add rings in components |
| Chosen or open | light green with an ink line (`choice` buttons, choice cards), ink (open filter button), lime (switch) |
| Off | grey and not clickable |
| Loading | spinner, the button keeps its color |
| Error | red line plus a message under the field |

Touch: controls are at least 44px high on a touch screen, or have a 44px tap area.

Sign-up journey spacing (Durga, 26 Dec 2026), the same on every screen: 8px from title to hint and from label to field, 12px between the items of a group, 24px between groups and above and below the content of a card, 20px at the sides on phones, 32px between the parts of `/welcome`.

## Shared parts

- `Button` variants: `default` (main), `outline` (white), `secondary`, `ghost`, `destructive`, `link`, `choice` (an answer or filter choice, with `aria-pressed`).
- **Filters**: `FilterPanel` in `src/components/ui/filter-panel.tsx` is the only filter pattern. One "Filters" button shows how many are on. It opens from the right on a computer and from the bottom on a phone. Choices apply with the button at the end; closing drops them. `AppliedFilter` shows what is on; a tap removes it. Admin's `FilterDrawer` is a thin wrapper around it.
- **Search**: `SearchField`.
- **Tables**: `Table` turns each row into a block on phones, with the column name beside each value (`table.css`). Pass `stack={false}` only when columns must be compared.
- Footer: `CustomerFooter` and the homepage footer have the same structure and links. Change both, and `seo-html.ts`. The `/onboarding` screens (questions and matches) have no footer; `/welcome` keeps it.
- Also: Input, Textarea, SelectField, Checkbox, RadioGroup, Switch, ChoiceCard, Tabs, Card, Dialog, AlertDialog, Sheet, DropdownMenu, Popover, Tooltip, Badge, Alert, Skeleton, Empty.
- Numbers: tables, `time`, `data` and `output` use `--font-numeric-table` (tabular numerals); `text-numeric` applies it elsewhere. `text-metric` uses `--type-metric` with `--line-height-metric` and `--tracking-metric`.
- Spacing uses --space-unit and section/field/inline roles; existing numbered compatibility dimensions preserve measured geometry. Typography uses central line-height/weight/metric tokens. Radius/shadow/layer/motion scales live in the theme.
- Admin compositions: Page, SectionCard, InfoTip, FeedbackNotice, RecordDetails, RowActions and confirmation hooks. Customer compositions include navigation, job/company cards, search/filter/onboarding controls and Feedback states.
- Use semantic headings, labelled controls, visible keyboard focus, Escape dismissal/focus return and reduced-motion support. Existing tests measure selected touch targets/contrast; they do not prove complete WCAG conformance.

## Icons

One open source set everywhere (Durga, 26 Dec 2026): [Phosphor](https://phosphoricons.com), MIT, outline, "regular" line weight, rounded ends.

- Import from `src/components/ui/icons.tsx`. Icons are named by meaning (`JobIcon`, `ExternalIcon`), not by shape. One meaning has one icon, and one icon has one meaning. The list is in `scripts/make-icons.mjs`; add a line there, run `node scripts/make-icons.mjs`, and export the icon.
- The script writes `src/shared/icon-paths.ts` (used by the app and the server's pages) and the CSS icons in `marketing-site/styles.css`. `npm run ui:check` fails when they are out of date, when a file imports another icon package, or when a component draws its own svg.
- Three sizes, set once in `theme.css`: 16px in badges, chips, small buttons and small text, 20px in buttons, fields and menus, 24px in empty states. The control picks the size; pass `size="sm"` only inside plain text. Don't use `size-*` classes on an icon.
- Buttons with words have no forward arrow. An icon with a word is fine where it helps to find the action (Edit, Share, Filters, Sign out). Don't add an icon that only repeats the heading beside it.
- Back is an arrow. The caret (`NextIcon`) is for rows that open, breadcrumbs and paging. `ExternalIcon` marks links and buttons that open another site.
- Logo: `BrandMark`, "The Skip" (dot, arc with an arrowhead, rounded company square). No box behind it in headers and footers: dark green `#05291C` on light backgrounds, lime `#A3F53D` on dark ones. Only the favicon and app icons put it on a dark green square. The public pages carry the same shapes in `marketing-site/index.html` and `LOGO` in `seo-html.ts`; the icon source is `public/favicon.svg`.
- Not part of the set: the logo (`BrandMark`), company logos, the Google logo, charts, the progress circle, the headline marks.
- Phosphor has no "no card" icon. The homepage uses its card with a slash in the same line weight.

## Layout policy

Administrator registries emphasize four/five key data columns plus one final action, with full details in dedicated routes/shared Sheets. Search is left; filters/actions group right. Job Intelligence now uses a tabbed primary workspace, detail sheets, four primary metrics plus operational disclosure, and three desktop settings columns that reduce responsively. Tables have bounded scroll/wrapping; do not duplicate hidden data in the DOM to fake compliance.

Customer discovery uses one full-width job row per result across desktop, tablet and mobile. The logo sits beside the job title and company name. Location appears with employment and workplace tags. View details and Apply are at the top right on wide cards and below the excerpt on narrow cards. Salary is omitted from listing cards. Header search feeds the same URL-backed Explore query. "Remote only" and the shared Filters button sit beside the heading, and below it on a phone. The signed-in account dropdown has a visible chevron beside the customer name. Personalized matches and remaining search results share the same row layout. Breakpoints are actual CSS/Tailwind conditions rather than an invented new grid system; inspect desktop.css, intelligence.css and customer component classes before modifying behavior. Jobs and Companies header menu links are removed; job and company routes remain reachable through their associated content.

The admin account menu is shown in the page header; the sidebar and mobile navigation drawer keep their space for branding and navigation only.

## Pages before sign-in

The homepage uses `marketing-site/styles.css`; the server's pages add `marketing-site/pages.css`. App screens that visitors see get `.public-site` or `.public-flow`, which only set larger text and page layout (`src/public-pages.css`); colors and components are the app's. A color changed in `styles.css` must be changed in `src/theme.css` too. Raise the `?v=` number on the css links (`marketing-site/index.html`, `seo-html.ts`) with every css change. `node scripts/make-share-images.mjs` redraws the share image, logo, `apple-touch-icon.png` and `favicon.ico`.

## Enforcement

npm run ui:check audits both administrator and all application TSX outside shared primitives. ESLint rejects literal palette classes, visual style attributes, local dark-color overrides, unjustified arbitrary classes and numeric duration/layer utilities. check-design-tokens rejects external raw dimensions, typography/layers, mixed raw-plus-variable values, local literal token definitions and undefined tokens. Structural breakpoint constants, intrinsic tracks, percentages and zero remain valid.

The [screen index](SCREENSHOTS/00-INDEX.md) identifies route, role, viewport and capture date. Images use an isolated synthetic database and dedicated QA accounts, not production customer information.

## Cards and headings

Use the default bordered card for content, the interactive variant for job and company cards, and the elevated variant for surfaces that need extra separation. Use the shared page title treatment for both applications. Keep the Explore heading and compact filter controls on the page canvas without an enclosing white card, and keep the results summary next to listings. Give names room to wrap on smaller cards. Use the compact admin sidebar for navigation, with grouped labels and an active state that remains legible when collapsed; keep account identity in the page header instead of repeating it at the sidebar bottom.

## Customer job cards and details panel

Use the shared Card, Badge and Button components for listing tiles. A job shows `NewBadge` beside its title for 24 hours after we found it: blue (`--new`), used for nothing else. Employment, workplace and seniority use distinct semantic badge variants. Use the shared Sheet for inline detail navigation, with a persistent close control, an independent scroll area and focus returned to the trigger.
