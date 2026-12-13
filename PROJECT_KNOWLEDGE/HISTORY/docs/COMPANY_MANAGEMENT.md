# Historical document: docs/COMPANY_MANAGEMENT.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](COMPANY_MANAGEMENT.md.original.txt).

---

# Step 4 — Company Management

Verified 29 November 2026. **GO for Step 5 development** on the existing React/Vite, React Router and Cloudflare Worker architecture. This does not certify a public production deployment. Authentication, PostgreSQL and the existing admin shell are preserved; MFA remains deferred.

## Delivered

- Protected listing, creation, details and editing at `/admin/companies`, `/admin/companies/new`, `/admin/companies/:id` and `/admin/companies/:id/edit`.
- Real registry totals, active/inactive counts and career URL availability.
- Database-side search by name/domain/industry; status, industry, country and career URL filters; name/creation/update sorting; bounded pagination of 10, 25, 50 or 100 rows (default 25). URL parameters preserve applied state.
- Shared forms with client/server validation, retained inputs on failure, duplicate resolution links, busy submission protection and unsaved-change prompts for links and document navigation.
- Accurate company information and private notes; Jobs, ATS Configuration and Sync History remain explicit future-module tabs. Settings provides confirmed, reversible activation/deactivation. No deletion endpoint exists.
- Dashboard total and the five latest company creation records come from PostgreSQL. Job/ATS/synchronization metrics remain unavailable.

## Database and migration

`supabase/migrations/20261129160000_companies.sql` is recorded as `companies_v1`. It was tested on a fresh isolated cluster, on an existing-auth upgrade and on replay, then applied to the connected hosted database. Hosted postflight: zero users, zero profiles and zero companies, preserving preflight counts. No production fixtures or administrator assignments were created.

`public.companies` contains the requested company information, UUID identity, immutable unique slug, generated normalized website domain, administrator creator FK, UTC timestamps and an optimistic concurrency version. Search uses pg_trgm GIN indexes; ordering and filtering have supporting B-tree/partial indexes. An existing pg_trgm installation in another schema is respected.

Duplicate detection uses the normalized hostname: lowercase, canonical URL parsing, removal of a trailing DNS dot and one `www.` prefix, independent of scheme, port, path, query and fragment. Different subdomains remain distinct. Same-domain registration is blocked by a unique database constraint, including concurrent requests. Review/edit the existing record or supply the correct distinct domain; there is no silent override. Names are not unique. Slugs include the generated UUID and remain stable after name changes. References use company ID.

RLS is enabled. Browser roles have no table privileges; only the backend runtime group receives SELECT/INSERT/UPDATE, with no DELETE. Better Auth cookies are not Supabase JWT claims, so policies do not assume `auth.uid()`. Server authorization is mandatory. Each write sets a transaction-local actor from the verified session; triggers verify that actor is a current verified, unbanned administrator, preserve identity/creation fields, advance version/timestamp and atomically insert a private audit event. Runtime clients cannot read or modify audit history.

## Services and API

`server/companies.ts` encapsulates database queries, list validation, duplicate conflicts, transactional writes and the authorized HTTP entry point. `src/shared/companies.ts` provides the typed contract and shared field validation. `server/auth.ts` injects the existing live `requireAdmin()` and trusted-origin checks. No second database adapter or authentication system was introduced.

| Endpoint                         | Purpose                                                                       |
| -------------------------------- | ----------------------------------------------------------------------------- |
| GET `/api/admin/companies`       | Paginated rows, matching count, global summary and bounded filter suggestions |
| POST `/api/admin/companies`      | Create using server-generated identity and session-derived creator            |
| GET `/api/admin/companies/:id`   | Retrieve one company                                                          |
| PATCH `/api/admin/companies/:id` | Update allowed fields or status; `expected_version` is mandatory              |
| GET `/api/admin/dashboard`       | Company totals and latest creation records                                    |

List parameters: `q`, `status=active|inactive`, `industry`, `country`, `careers=yes|no`, `sort=name|added|updated`, `page`, `page_size`. Unknown/repeated parameters are rejected. Literal search wildcards are escaped. Rows/counts/facets share a read-only repeatable-read snapshot. Suggestions are capped at 200 industries and 250 countries; exact filtering remains available through text inputs.

Responses use 201 creation, 400 invalid input/ID/query, 401 no valid session, 403 insufficient permission or untrusted origin, 404 missing company, 405 unsupported methods, 409 duplicate/stale edit, 413 oversized data, 415 non-JSON input and generic 503 infrastructure failure. Duplicate conflicts expose only the existing record's ID/name/domain to an already authorized administrator. Request bodies are limited to 128 KiB. Protected fields are rejected, not mass-assigned. SQL is parameterized; output is rendered as text.

## Components and files

- `src/admin/companies/CompanyList.tsx`: listing, filters, table and pagination.
- `CompanyForm.tsx`: shared add/edit form and unsaved-change protection.
- `CompanyDetails.tsx`: details header, overview and company tabs.
- `components.tsx`: logo initials, status badge, external link, summary cards, row menu, confirmation dialog and loading state.
- `api.ts`: typed requests, safe failures, resource loading/cancellation and session denial handling.
- `companies.css`: responsive styles within the existing theme.
- Existing `AdminApp`, navigation, `AdminNavigation` and Dashboard connect these components.
- `scripts/migrate.mjs`, local HTTP adapter, Worker smoke script and foundation tests were updated; `tests/companies.spec.ts` adds module tests.

Logo URLs are stored as optional references and opened only through explicit links. Initials are displayed. Neither tier automatically fetches company websites, logos or career pages. Unsafe schemes, embedded credentials, IP/local hosts and invalid LinkedIn company links are rejected. External links use opener/referrer protections. No ATS tokens, credentials, job tables or customer API were added.

## Verification results

The clean full Playwright run passed **52/52 cases** across desktop Chromium and Pixel 7 emulation: no failures, skips or flaky cases; duration 175.712 seconds. This includes all 42 prior foundation/security cases and ten company cases. The isolated database fixtures never used hosted credentials.

Coverage includes real create/edit/read, counts, stable identity/creation timestamps, same-name organizations, normalized-domain conflicts and races, optimistic version conflicts, search/filter/sort/page boundaries, required fields, unsafe URLs, malformed/oversized JSON, SQL injection strings, manipulated protected fields, anonymous/customer denial, origin checks, role revocation, no DELETE, database constraints/RLS, atomic audits, migration replay and auth-preserving upgrades. Existing expiry, logout replay, bans, role assignment, password recovery and profile isolation regressions pass.

The actual emitted Cloudflare Worker bundle also passed company creation, private retrieval, status update, dashboard count and revoked-session checks against a separate disposable PostgreSQL cluster. No individual jobs or outbound company URL requests were made.

Responsive checks covered company list/details/edit at 1440, 1024, 768, 390 and 320 pixels, alongside the foundation's six required widths. The wide table scrolls within a labelled keyboard-focusable region; page overflow is absent. Form labels/errors, Radix tab keyboard movement, confirmation cancellation, account-menu keyboard behavior and focus states were exercised. Screenshots were inspected; inherited public form direction and primary-button contrast were corrected. This is not a complete screen-reader audit.

`npm run typecheck`, `npm run lint`, production build and Wrangler bundling pass. `test-results/.last-run.json` records a passed run with no failed IDs. Generated screenshots are in `test-results/`; later runs may replace them.

## Remaining limitations

- Public deployment, real mail delivery and deployed database identity/TLS still require the live release checks in `QA_REPORT_PHASE_1_3.md`. No deployment was performed.
- The owner's exact hosted account is not yet assigned; use the confirmed operator procedure in `ADMIN_SECURITY.md`.
- Unsaved changes prompt on links and document unload; React Router same-document browser Back/Forward is not blocked by this BrowserRouter implementation.
- Logos use initials and an explicit reference link. Domain-based duplicates require an administrator to resolve the data; multiple legal organizations on exactly one hostname need a future explicit policy change.
- Active status is stored and explained now; future discovery/synchronization services must explicitly require active companies.
- ATS, jobs, imports and synchronization remain outside Step 4. Step 5 is separately authorized; Step 6 is not started.
