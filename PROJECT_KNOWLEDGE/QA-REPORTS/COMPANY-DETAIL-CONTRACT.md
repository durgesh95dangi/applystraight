# Anonymous company-detail contract review

Date: 9 December 2026. QA-001 is the same `tests/companies.spec.ts` security case failing once in Desktop Chrome and once in Pixel 7 in the historical Step 16 report: expected 404, received 200. The later PostgreSQL-independence edit already replaced that obsolete assertion with a public-profile check. This review establishes the contract and expands the fixture coverage; it does not weaken authorization or change public endpoint access.

## Intended access contract

| Request | Guest | Verified customer | Verified administrator |
| --- | --- | --- | --- |
| `GET /api/companies/{slug-or-uuid}` for an active company | 200, `{company}` safe projection | Same projection | Same projection |
| `GET /api/companies/{slug-or-uuid}/jobs` | 200, safe company and eligible jobs | Same projection | Same projection |
| Either public request for an inactive/missing company | 404 `COMPANY_NOT_FOUND` | Same | Same |
| Public company writes | 405, `Allow: GET` | Same | Same |
| `GET/PATCH /api/admin/companies/{uuid}` | 401 | 403 | Live administrator session; mutation also requires canonical Origin and valid version/input |

An active company profile may have zero eligible jobs. Company presence and job publication are distinct: the profile's count and job feed use `CUSTOMER_ELIGIBLE_SQL`. Hidden, draft, suppressed, blocked and otherwise ineligible jobs do not become public by exposing their company profile. The database `anon`/`authenticated` roles have no direct registry SELECT privilege; HTTP guests use the application's explicit projection through the restricted server group.

## Trace and privacy boundary

`CompanyProfilePage` in `src/customer/CompaniesPages.tsx` calls `fetchPublicCompanyJobs` in `src/lib/customer/discovery.ts`. `createApi` in `server/auth.ts` dispatches `/api/companies` to `createPublicJobsService` in `server/customer/public-service.ts`. Profile and company-job routes both call `getPublicCompanyProfile` in `server/customer/companies-directory.ts`, using a bound UUID or case-insensitive slug lookup restricted to `c.status = 'active'`.

The SQL selects public columns explicitly. `toDirectoryItem` constructs the response field by field and the profile adds a validated `linkedin_url`. The public fields are ID, name, slug, website domain/URL, careers/logo URL, industry, size, headquarters city/country, description, eligible-job count and LinkedIn URL. Internal notes, creator, timestamps, version, metrics and ATS/board configuration are excluded. Company-job search independently applies the shared eligibility predicate. Public profile caching is process-local; completed administrator mutation requests invalidate it in that process, with bounded TTL across other processes.

The separate administrator path calls `createCompanyServices`, whose first operation is authorization. Its callback calls `requireAdmin` and `checkOrigin`; the repository returns administrative columns and metrics only behind that gate. PostgreSQL write triggers also require a live administrator actor. Changing the public route to require login would break guest company discovery and SEO and is not the intended fix.

## Fixture and affected checks

The company security fixture creates real verified administrator/customer identities and a real active company containing private sentinel notes. It now asserts the exact public response for both ID and slug, for guest and customer, checks the same company inside the company-job response, confirms private notes/creator/version/metrics remain available to the authorized admin, denies access to that same admin record for guest/customer, and rejects public writes. It warms both profile aliases, deactivates via the real admin API, requires identical safe 404 responses for inactive and missing IDs/slugs (including `/jobs`), then reactivates and verifies public reads recover. Existing revocation, origin, mass-assignment, RLS, migration replay and UI checks remain in the same suite.

Affected run: `npx playwright test tests/companies.spec.ts --reporter=line,json`, using app/DB/mail ports 5197/55457/8049 and disposable PostgreSQL: **10 passed, 0 failed, 0 skipped**, covering both projects. [Raw report](../../qa/company-detail-contract/regression.json). The Node runtime verifier additionally checks safe anonymous company ID/slug responses and company SEO after an authenticated write through the standalone server. [Runtime report](../../qa/step16/production-runtime.json).

The old [263/2/9 Step 16 report](../../qa/step16/regression.json) remains unchanged as historical evidence. A focused company-suite pass does not supersede the full-suite mobile discovery issue QA-003; see the latest full-run entry in [known issues](KNOWN-ISSUES.md).
