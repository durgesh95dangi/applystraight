# Historical document: QA_REPORT_DESIGN_SYSTEM.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](QA_REPORT_DESIGN_SYSTEM.md.original.txt).

---

# Design-system completion audit

Reviewed against the original design-system request and the Step 13 implementation. Client date: 6 December 2026.

## Result

Application styling uses the central `src/theme.css` tokens, the shared Tailwind scale and locally owned shadcn primitives. Feature CSS composes layouts from those tokens. Existing compatibility dimensions remain in the theme to preserve established geometry.

The initial audit passed the older color/control checks but exposed gaps those checks did not cover. These are now fixed:

- Step 13's local spacing, typography, border and table/picker bounds now resolve from named theme tokens. The undefined spacing variable and local fallback were removed.
- Older public, authentication and administrator CSS now uses central line-height, font-weight, viewport and illustration-angle tokens. Shared component durations and layers use named theme utilities.
- Job Intelligence registries use five key data columns and one Details action. Complete fields and existing configuration actions remain available in shared Sheets, with Escape dismissal and focus return.
- Search stays left and filter/action groups stay right. Review selection is part of the job identity cell.
- The overview has four primary metrics, an operational-statistics disclosure, and a three-column desktop settings form that reduces to two and then one column.
- Notifications use shared feedback components. The design reference demonstrates the new workspace foundations.
- Mobile page headings no longer inherit the desktop flex basis as an oversized vertical height.
- Six native controls introduced in newer customer search, filter and onboarding components now compose the shared Button and Label primitives. Their event handlers, accessible roles and selected states are preserved.

## Enforcement

`scripts/check-design-tokens.mjs` now rejects raw dimensions, values mixed with variables, numeric line heights/font weights/layers, local literal token definitions and undefined CSS variables. ESLint also rejects numeric duration/layer utilities, alongside existing palette, dark-color, inline-style and arbitrary-value restrictions. `npm run ui:check` audits both administrator and application-wide component usage, and runs as part of lint. Regression tests exercise both enforcement and actual token propagation into feature layouts.

Structural breakpoints, percentages, zero values, intrinsic grid tracks and documented runtime positioning remain valid. Base UI supplies the tooltip `--available-width` variable at runtime.

The application-wide audit found **70 TSX files, 26 shared component families, zero violations outside the shared UI primitives**. The administrator audit found **43 components, 22 shared component families, zero violations**. Evidence: `qa/design-system-application-controls.json` and `qa/design-system-current-audit.json`.

## Validation

- Previous full regression (5 December): **249 passed, zero failed, nine expected skips** across desktop/mobile projects. Evidence: `qa/evidence/final-admin/commands/design-system-current-full-regression.json`.
- Final mobile-header, responsive navigation, authentication and design-reference recheck: **seven passed, zero failed, one expected skip**. Evidence: `qa/evidence/final-admin/commands/design-system-final-header-retest.json`.
- Customer onboarding and discovery: **12 passed** in the broader customer run. Its four completion-check failures were corrected and rechecked separately: **four passed, zero failed**. Evidence: `qa/evidence/final-admin/commands/design-system-customer-controls-retest.json` and `design-system-customer-completion-isolated.json` in the same directory.
- Final lint and production build: **passed**. Evidence: `qa/evidence/final-admin/commands/design-system-final-lint.json` and `design-system-final-build.json` in the same directory.

The full regression preceded the last mobile-header adjustment and the newer customer control migration. The final targeted rechecks cover those adjustments. Existing API contracts, authentication, record identifiers and job-processing behavior were preserved.

The customer completion tests needed exact accessible-name selectors, a salary fixture accepted by the existing normalizer, authentication/save-response synchronization, and cleanup of fixture reports before deleting their users. Their privacy, lifecycle, persistence, XSS and authorization assertions remain intact.

A concurrent QA run occupied the default test ports during a retry. The final four checks ran against an isolated copy of the same application and test assertions on ports 5194/55454/8046. Only ports and temporary sibling-directory imports differed; source hashes and changes are recorded in `qa/design-system-isolated-test-sources.json`. The other QA run was left running.

**Completion status: complete. No outstanding design-system audit violations.**

Interactive reference: `http://127.0.0.1:5173/design-system`. Feature: `http://127.0.0.1:5173/admin/intelligence`.
