# Historical document: docs/ADMIN_FOUNDATION.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](ADMIN_FOUNDATION.md.original.txt).

---

# Admin application foundation

This records the Step 3 foundation milestone. Companies and ATS Configuration were subsequently implemented; see [Company Management](COMPANY_MANAGEMENT.md) and [ATS Configuration](ATS_CONFIGURATION.md) for current module behavior and verification.

The admin application uses the existing React Router, Vite, Better Auth and Cloudflare Worker implementation. Its shared layout is independent of existing public and account pages. No Next.js migration, database migration or new dependency was required for this phase.

## Routes and navigation

`src/admin/navigation.ts` is the single source for page titles, descriptions, icons, planned capabilities and grouped navigation.

| Group               | Page             | Route                  |
| ------------------- | ---------------- | ---------------------- |
| Overview            | Dashboard        | `/admin/dashboard`     |
| Management          | Companies        | `/admin/companies`     |
| Management          | Jobs             | `/admin/jobs`          |
| Data & Integrations | ATS Integrations | `/admin/integrations`  |
| Data & Integrations | Synchronization  | `/admin/sync`          |
| Data & Integrations | Normalization    | `/admin/normalization` |
| Administration      | Users            | `/admin/users`         |
| Administration      | Audit Logs       | `/admin/audit-logs`    |
| Administration      | Settings         | `/admin/settings`      |

`/admin/login` remains outside the shared layout. `/admin` redirects to the dashboard. Unknown admin paths use a protected not-found page.

Module pages are explicit placeholders. Audit events already exist in the backend, but this phase does not expose or implement their viewer. Settings includes read-only details from the verified session and a link to the existing password-change flow.

## Shared layout and components

- `AdminLayout` coordinates the protected outlet, layout state and logout.
- `AdminSidebar`, `AdminNavigation` and `AdminMobileDrawer` provide the desktop rail and modal mobile drawer.
- `AdminHeader`, `Breadcrumbs` and `AdminAccountMenu` show current context and the real authenticated administrator.
- `AdminPageHeader`, `SectionCard`, `StatCard`, `StatusBadge` and `ActivityList` provide reusable page content.
- `EmptyState`, `ErrorState`, `LoadingSkeleton`, `PageLoading` and `AdminPagePlaceholder` provide consistent states.
- `session.ts` verifies the current administrator through the existing protected API and exposes the verified identity to route content.

The sidebar is 248px expanded and 72px collapsed. Its preference is stored locally under `directapply.admin.sidebarCollapsed`; failure to access local storage falls back safely. The header is 64px on desktop and 60px on mobile. Below 768px the persistent sidebar becomes a modal drawer. Dashboard cards use four, two or one columns as space permits.

Existing shadcn/ui Card/Button primitives, Lucide icons and the installed Radix Dialog, DropdownMenu and Tooltip primitives are reused. The theme uses scoped admin styles and follows an existing `html.dark` class when present. No new theme switcher, search control or notification control is introduced.

## Dashboard data contract

Operational modules do not exist yet, so company/job/board statistics are unavailable, rather than fabricated zeros. Provider names are real supported targets; each provider is explicitly not configured. Synchronization timestamps, outcomes and task counts are unavailable. The activity list is empty because its future business-event service is not connected.

`StatCard` accepts a number or null, an optional loading state and supporting text. Null renders an accessible unavailable state. A future service can supply a known zero without changing the component. `ActivityList` accepts typed events; the dashboard currently supplies an empty list. No mock records, metrics tables, ATS calls, polling scheduler or fake chart points were added.

Quick actions navigate to the corresponding planned module pages. No company creation, imports, job editing, user management or synchronization operation is enabled.

## Authorization and state handling

The existing server independently protects every admin document and administrative API. The shared client layout requests `/api/admin/session` before rendering protected content and revalidates whenever the pathname changes. New route content remains behind a skeleton until verification succeeds. Responses never authorize from local storage or sidebar state.

Focus and visibility events revalidate the session, with in-flight checks coalesced into one request. An already verified page remains stable during background checks; revocation/denial clears its identity and content immediately when the server responds. Route-change focus and scrolling occur once per location, preserving the current reading position on background refresh.

401 responses return to admin login. 403 responses show access denied. Network/server failures show a generic retry state without rendering server response text. Logout uses the existing Better Auth sign-out endpoint and invalidates the current session. New server handlers and future server actions must still call the server authorization utilities independently.

## Accessibility and verification

Navigation has active-page semantics, labelled icons, keyboard-visible focus and a skip link. Radix supplies modal focus trapping, Escape handling, dropdown keyboard selection and focus restoration. Collapsed navigation uses accessible labels and tooltips. Each page has a title and main heading; route transitions update browser titles and focus context.

Automated coverage exercises all pages and shortcuts, browser back/forward, session refresh, collapse persistence, tooltips, mobile focus trapping, account details/logout, loading/error recovery, direct-route denial, cookie tampering, escaped identity text and text contrast. Viewport checks cover 1920, 1440, 1280, 1024, 768 and 390px, with additional 320px overflow checks. These checks are not a complete assistive-technology or cross-browser certification.

The admin application is loaded as a separate JavaScript/CSS chunk. Public pages do not download the admin UI on entry. Code splitting is a performance boundary; server authorization remains the security boundary.

See [QA report](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_1_3.md) for executed results, fixed issues, release limitations and the decision about proceeding to company management.
