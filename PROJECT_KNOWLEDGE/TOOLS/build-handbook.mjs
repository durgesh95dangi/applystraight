import { readFile, writeFile, mkdir } from "node:fs/promises";
import { posix } from "node:path";
const base = "PROJECT_KNOWLEDGE";
const inv = JSON.parse(await readFile(`${base}/DATABASE-REFERENCE/source-inventory.json`, "utf8"));
const features = JSON.parse(await readFile(`${base}/DATABASE-REFERENCE/features.json`, "utf8"));
const endpoints = JSON.parse(await readFile(`${base}/API-EXAMPLES/endpoints.json`, "utf8"));
const schema = JSON.parse(await readFile(`${base}/DATABASE-REFERENCE/schema.json`, "utf8"));
const diag = async (id) => "\n\n```mermaid\n" + await readFile(`${base}/DIAGRAMS/${id}.mmd`, "utf8") + "```\n";
const put = (file, text) => writeFile(`${base}/${file}`, text);
const src = (p) => `[${p}](../${p})`;
const esc = (s) => String(s ?? "—").replaceAll("|", "\\|").replaceAll("\n", " ");
const titles = ["START-HERE", "PROJECT-OVERVIEW", "PRODUCT-REQUIREMENTS", "SYSTEM-ARCHITECTURE", "CODEBASE-MAP", "INFORMATION-ARCHITECTURE", "USER-FLOWS", "DATABASE-SCHEMA", "INTERNAL-API-REFERENCE", "EXTERNAL-API-INTEGRATIONS", "COMPLETE-DATA-FLOW", "BUSINESS-RULES", "NORMALIZATION-ENGINE", "ADMIN-APPLICATION", "CUSTOMER-APPLICATION", "ADMIN-CUSTOMER-CONNECTION", "AUTHENTICATION-SECURITY", "WORKERS-SYNCHRONIZATION", "SEARCH-MATCHING", "DESIGN-SYSTEM", "ENVIRONMENT-CONFIGURATION", "DEPLOYMENT-INFRASTRUCTURE", "TESTING-QA", "PROJECT-STATUS", "TECHNICAL-DECISIONS", "TROUBLESHOOTING", "DEVELOPER-HANDBOOK", "AI-AGENT-INSTRUCTIONS", "CHANGELOG", "DOCUMENTATION-VALIDATION"];
const filenames = titles.map((title, i) => String(i).padStart(2, "0") + "-" + title + ".md");
let docs = {};
docs[0] = `# DirectApply developer and AI handover

**Local PostgreSQL independence (9 December 2026):** npm run dev runs the existing persistent PostgreSQL database, shared API and local mailbox without a Supabase project, SDK, CLI or key. Active SQL is in database/migrations; old provider-specific SQL is archived in database/legacy. See [migration and preservation evidence](POSTGRESQL-INDEPENDENCE.md).

DirectApply discovers employer vacancies through public ATS feeds, normalizes and stores them, lets administrators review publication, and lets customers find, match and bookmark jobs before applying on the employer's website. It does not submit applications.

**Current implementation:** React/Vite browser applications, one shared Better Auth/domain API, PostgreSQL and independent Node/pg-boss workers. There is no Next.js application, React Server Component tree or Next.js server-action layer. The supplied illustrative diagrams have been corrected.

**Release status:** local functionality exists; public launch is not approved or verified. Step 16 remains partial. Its latest complete regression recorded 263 passes, two failures and nine expected skips. The partial Node production adapter has a failing smoke check. These are findings, not fixes made during this documentation task. See [status](23-PROJECT-STATUS.md) and [validation](29-DOCUMENTATION-VALIDATION.md).

## Start and navigate

Use Node matching package.json's engine (at least 22.18.0; inspected tools ran Node 24.19.0). Run npm ci, then npm run dev. The development launcher creates a private persistent PostgreSQL cluster and mailbox. It does not require a hosted database. Keep that cluster; restarting is not permission to reset it.

- Development site: http://127.0.0.1:5173/.
- Administrator login: http://127.0.0.1:5173/admin/login.
- Customer discovery: http://127.0.0.1:5173/explore; customer home /home, private bookmarks /saved.
- UI reference: http://127.0.0.1:5173/design-system.
- Local mailbox: http://127.0.0.1:8025/; development only.
- Production URL, DNS, TLS, mail delivery and host credentials: not verified; never infer them from a localhost screenshot.

For a development administrator, register and verify a dedicated account, inspect its UUID with npm run admin:role -- --local --email you@example.test, then use the exact --user-id, --role admin and --confirm-email arguments shown in [the handbook](26-DEVELOPER-HANDBOOK.md). No default administrator password exists.

## Reading paths

| Task | Read first | Then inspect |
| --- | --- | --- |
| Understand everything | 01, 03, 23 | 04, 07, 10 and diagram index |
| Change admin behavior | 13, 15, 16 | Feature map and corresponding service |
| Change customer behavior | 14, 18 | Customer route and shared projection |
| Add ATS provider | 09, 12, 17 | providers registry and extraction adapters |
| Change schema | 07, 11, 24 | Actual ordered migrations and integrity guards |
| Debug synchronization | 17, 25 | Worker, schedules, durable intent and queue |
| Change authentication | 16 | Auth hooks and live authorization, never client role state alone |
| Fix UI | 19 | theme.css, shared primitives and affected view |
| Deploy or migrate hosting | 21, 23 | Approval gates and unfinished infrastructure |

## Commands

- npm run lint: UI AST audit, ESLint, CSS tokens, TypeScript and formatting.
- npm run build: TypeScript and Vite assets.
- npm test: isolated browser regression with synthetic failure fixtures.
- node scripts/step16-regression.mjs: same regression on its own configured ports; inspect current failures.
- npm run test:worker: build and emitted Cloudflare runtime verification.
- npm run sync:local and npm run sync:local:health: independent development worker and health.
- npm run db:migrate: trusted operator migration using private DATABASE_URL.
- npm run deploy:check: Cloudflare package dry run, not a deployment.

## Invariants

Keep stable job identity and first discovery dates; preserve active administrator overrides and saved references. Failed/partial snapshots cannot close missing jobs. Remote does not imply worldwide. Public feeds use explicit eligibility and safe projections. Imported content must be sanitized. Never copy keys, cookies, private profiles or raw production payloads into documentation. Production changes, purchases, DNS and public release require explicit authorization.

## Documentation index

${filenames.map((file, i) => `- [${String(i).padStart(2, "0")} ${titles[i].replaceAll("-", " ")}](${file})`).join("\n")}

- [Visual diagram index](DIAGRAMS/00-INDEX.md): 57 editable diagrams and rendered previews.
- [Source module reference](04-CODEBASE-MAP.md) and [schema reference](07-DATABASE-SCHEMA.md).
- [Machine-readable manifest](project-manifest.json).
- [Historical documentation register](HISTORY/00-INDEX.md): preserved context, not current completion claims.
- [QA evidence register](QA-REPORTS/00-INDEX.md).

Future agents must read [27-AI-AGENT-INSTRUCTIONS.md](27-AI-AGENT-INSTRUCTIONS.md), inspect current source and update affected knowledge in the same change.
`;
docs[1] = `# Project overview

DirectApply serves people looking for current opportunities and a solo operator maintaining the source catalog. Target markets in the brief are the United States, United Kingdom and other international markets; the repository does not establish current traffic, revenue, customers or commercial employer partnerships.

Customers can browse without an account, search/filter public jobs, inspect full descriptions and official application URLs, browse companies and use verified accounts for preferences, recommendations and saved jobs. Administrators curate companies and boards, normalize and ingest source data, correct effective fields, manage publication and duplicates, run synchronization, review reports and monitor operations.

The MVP supports Greenhouse, Lever Global/EU, Ashby and manual jobs. PostgreSQL provides persistence, search and the pg-boss queue. Matching/classification is deterministic; no paid AI model is required. Redis, Elasticsearch, Kubernetes, automatic application submission and two-factor authentication are absent from this scope.

Public API accessibility is not evidence of unrestricted republication rights. Employer/ATS terms, accurate contact details and jurisdiction-specific legal review remain launch work. Personalization is a ranking aid, not a guarantee of compatibility, freshness or employment. Application-click events are not confirmed applications.

Implemented capabilities and exact files are in [the feature map](04-CODEBASE-MAP.md). Future hosting, backup delivery, external alerts and beta participation are distinguished from implementation in [status](23-PROJECT-STATUS.md).
`;
docs[2] = `# Product requirements and traceability

This PRD reconstructs the implemented product and explicit release requirements from source and preserved project records. Requirement IDs below are stable handover identifiers; they do not imply that an earlier PRD used identical numbering.

## Functional requirements

| ID | Requirement | Implementation | Function | Database | Test | Verification |
| --- | --- | --- | --- | --- | --- | --- |
${features.map((f) => `| ${f.id} | ${esc(f.description)} | ${src(f.ui)}; ${src(f.service)} | ${f.function} | ${f.table ?? "None"} | ${src(f.test)} | Source-inspected; refer to current suite evidence |`).join("\n")}

## Nonfunctional and release requirements

| ID | Requirement | Implementation / verification boundary |
| --- | --- | --- |
| SEC-001 | Server-enforced roles, ownership and trusted mutation origins | Auth and authorization source; authorization regressions; no client-only gate |
| SEC-002 | No source/private profile leakage; sanitize imported HTML | Public projections, sanitization and regression cases |
| DATA-001 | Stable identities, transactional ingestion and preserved discovery dates | Source uniqueness, job repository and lifecycle tests |
| DATA-002 | Failed or incomplete snapshots cannot mass-close valid jobs | Worker reconciliation and anomaly controls |
| UX-001 | Mobile customer and desktop administrator usability | Shared system, responsive regression and isolated screenshots; not a complete WCAG certification |
| PERF-001 | Measure search, matching and ingestion on representative scale | Historical benchmarks exist; fresh production capacity is unverified |
| OPS-003 | Persistent queue, bounded retries, heartbeats and recovery | Implemented Node/pg-boss services; host restart policy unconfigured |
| REL-001 | Repeatable deploy, backup restore and rollback | Partially implemented Step 16; launch blocker |
| REL-002 | Explicit approval before public deployment | No deployment performed by this handover |
| DOC-001 | Self-contained source-linked developer knowledge | This folder and executable validation tools |

## Personas

- A: Product/UX design, US/UK, remote/hybrid, full-time, mid-level.
- B: Software/backend engineering, Canada/Germany, remote, full-time/contract, senior.
- C: Data/business analysis, India, flexible workplace, full-time/internship, entry.
- D: Open roles, unrestricted geography and flexible employment/experience.

These are controlled QA personas from customer requirements and tests, not claimed real users. Explicit geographic conflicts must remain excluded; unknown restrictions are not confirmed compatibility. See [matching](18-SEARCH-MATCHING.md).

## Acceptance

For a feature change, inspect the mapped service, keep its data/authorization contracts, run meaningful tests and update the relevant requirement and evidence. Public launch additionally needs resolved critical defects, accepted legal/content constraints, a working approved host, measured capacity, secured secrets, tested restore, monitoring delivery and documented rollback. Local source presence cannot satisfy hosted-release criteria.
`;
docs[3] = `# System architecture

Local operation has no Supabase service dependency. scripts/migrate.mjs reads the provider-neutral database/migrations directory. The historical identity-provider migration in database/legacy is not executed. Existing database paths, credential keys and migration version identifiers are preserved. [PostgreSQL independence](POSTGRESQL-INDEPENDENCE.md) records the change.

The browser is a React 19 client booted by src/main.tsx and routed by React Router. Vite builds static assets. App.tsx selects landing/auth/account, administrator and customer application trees. AdminLayout and CustomerLayout share owned UI primitives and theme tokens but have different navigation, density and session behavior.

The backend is a set of Fetch Request/Response services composed by server/auth.ts createApi. Cloudflare's server/worker.ts adapter supplies PostgreSQL, email transport and ASSETS. Local scripts/dev.mjs supplies the same API behind Vite and a local mailbox. The newly added server/web-runtime.mjs is a partial alternative Node adapter; its failing smoke check means it is not a verified production replacement.

There are no Next.js server components, app-router files or server actions. Kysely is used as Better Auth's PostgreSQL dialect; business repositories chiefly use parameterized pg queries rather than an assumed schema ORM.

PostgreSQL holds identity, private source payloads, normalized/effective data, customer state, operational history and the pg-boss queue. Independent Node processes poll schedules, claim durable tasks and reuse the shared extraction/normalization/storage code. They are distinct from Cloudflare request workers and do not run persistently inside a web invocation.

## Boundaries

1. Browser inputs, provider content and external URLs are untrusted.
2. The shared API enforces live sessions, roles, Origin and validation; repositories enforce ownership/versioning and transactions.
3. Provider HTTP is restricted to approved HTTPS hosts with bounded responses and blocked redirects.
4. Public discovery returns explicit safe projections, not raw database rows or administrator notes.
5. Owner/migration, web and background worker privileges are distinct.
6. Email sending keys and database credentials remain private runtime configuration.

See [security](16-AUTHENTICATION-SECURITY.md), [data flow](10-COMPLETE-DATA-FLOW.md), [workers](17-WORKERS-SYNCHRONIZATION.md) and [deployment](21-DEPLOYMENT-INFRASTRUCTURE.md).
` + await diag("02-COMPLETE-SYSTEM-ARCHITECTURE");

let routes = inv.routes.filter((r) => r.path !== "*");
const seenRoutes = new Set(); routes = routes.filter((r) => !seenRoutes.has(r.path) && seenRoutes.add(r.path));
const customerPrivate = new Set(["/onboarding", "/saved", "/profile", "/profile/edit", "/profile/preferences", "/profile/settings", "/account", "/account/change-password"]);
const routeAccess = (p) => p.startsWith("/admin") && p !== "/admin/login" ? "Verified live administrator; AdminLayout" : customerPrivate.has(p) ? "Verified account; ProtectedCustomer or legacy Account" : "Public or public/customer adaptive layout";
docs[5] = `# Information architecture and actual routes

Routes below come from explicit React Router JSX. Parameterized patterns stand for records/sections, not independent fabricated pages. Root App path dispatch selects AdminApp and CustomerApp before the remaining catch-all. Navigation metadata's historical planned arrays are not evidence that implemented modules are placeholders.

| Route | Access/layout | Router / element | Primary data and behavior |
| --- | --- | --- | --- |
${routes.map((r) => `| ${r.path} | ${routeAccess(r.path)} | ${src(r.source)} · ${esc(r.element)} | ${r.path.startsWith("/admin") ? "Shared administrator API and role-gated view" : r.path.startsWith("/profile") || r.path === "/onboarding" || r.path === "/saved" ? "Own customer state through /api/customer" : r.path.startsWith("/jobs") || r.path.startsWith("/companies") || r.path === "/explore" ? "Eligible public discovery projection" : "See page module and auth/session state"} |`).join("\n")}

## Job Intelligence sections

The /admin/intelligence workspace contains Overview, Job Categories, Role Families, Job Roles, Skills Library, Classification Rules, Classification Review, Classification Tester, and Import and Export. They resolve through :section and share a tabbed workspace. Role/skill :id detail routes contain aliases, associations, related roles, rules, jobs and history; these are not separate sidebar pages. Inspect the current intelligenceTabs and content selection in IntelligencePage.tsx when changing navigation.

## State and data conventions

Administrator lists use LoadingSkeleton, EmptyState and ErrorState; protected loading must not flash restricted content. Customer views use the customer Feedback components and own session provider. Filter URL state is preserved by the relevant page; forms use executable shared validators. Unknown paths return a deliberate not-found state. The API catalog gives operation/query dependencies and the codebase pages give exact imported components.

Explicit routes: ${routes.length}; wildcard fallbacks are not counted as screens. Operational /robots.txt, /sitemap.xml and /sitemaps/* are server document routes, listed in [SEO/deployment](21-DEPLOYMENT-INFRASTRUCTURE.md), not React screens.
` + await diag("09-ROUTE-AND-LAYOUT-RELATIONSHIPS");

docs[6] = `# Complete user flows

The flows below identify entry, prerequisites, contracts, state changes and failure recovery. [The diagram index](DIAGRAMS/00-INDEX.md) includes separate editable diagrams for all critical administrator, customer and background journeys.

## Administrator workflows

| Objective / entry | Preconditions and action | System and data | Success / failure |
| --- | --- | --- | --- |
| Sign in: /admin/login | Verified administrator email/password | Better Auth sign-in then GET /api/admin/session; live session/role join | Dashboard; regular-user admin-login session is signed out with a recovery link |
| Create/edit company | Administrator; version for edits | CompanyForm → companies API → validateCompany → company/schedule transaction | Detail/list updates; duplicate/domain/version errors stay actionable |
| Configure ATS | Active company and verified provider ownership | BoardForm → candidate test → actor-bound receipt → board config | Connected board; config changes invalidate proof; 401/403/404/429/timeouts are typed |
| Fetch/normalize/import | Connected eligible board and current config version | extractJobs → private preview → Normalizer → guarded ingestion | Stable jobs/results; preview expiry/rule-version conflict requires re-preview |
| Manual job | Real company and validated input | JobForm → normalizeManual → duplicate warning → manual storage | Draft/review; no invented ATS ID |
| Publish/hide/restore/close | Current job version and reason | Management action → transaction → refreshEffectiveJobs and audit | Public projection changes or state/version conflict |
| Correct effective fields | Permitted typed fields | Persistent active overrides; source unchanged; later sync reapplies overrides | Customer sees effective data; explicit remove restores source-derived field |
| Review duplicates | Candidate and canonical decision | Sorted locks, explicit reversible canonical link | Suppression preserved across source import; conflict rolls back |
| Schedule / Sync Now | Active company; enabled connected boards; automation settings | Company schedule or manual POST creates durable intents → pg-boss → worker | History shows queued/running/completed/retry; pause/anomaly blocks unsafe processing |
| CSV company import | Bounded CSV and column mapping | Upload → validate → exclude rows → explicit confirmation → admin-operations chunks | Per-row results and export; retry failed eligible work without unconditional scraping |
| Monitor / alerts | Administrator | Sampled health, queue/freshness/quality, in-app alert acknowledgment | Observe recovery; acknowledging is not repairing underlying failure |
| Users / reports | Authorized user action or report version and reason | Live role enforcement, last-admin guard, review metadata and append-only audit | Updated account/report; forbidden or stale actions rejected |

## Customer workflows

| Objective / entry | Preconditions and action | System and data | Success / failure |
| --- | --- | --- | --- |
| Guest discovery /explore | None | Public search, validated filters, active eligibility | Safe cards; empty/error state with filter/reset/retry |
| Register /signup | Valid email/password | Role forced to user; verification sent through configured transport | Verify then login; invalid/expired tokens show recovery |
| Login /login | Verified usable account | Better Auth, safe next URL, account role and onboarding state | Customer destination or admin dashboard; denied credentials/ban never grant access |
| Password recovery | Request reset and validate token | Mail callback fragments, Better Auth reset, session revocation | New sign-in; invalid/expired reset cannot authenticate |
| Onboard /onboarding | Authenticated customer | Six steps: roles, locations, workplace, employment, experience, review; drafts persisted | Finish validates and marks completed; back/reload resumes; required roles/open-any rule enforced |
| Recommended /home | Own preferences | getPersonalizedRecommendations, bounded eligible candidates and exact/broader groups | Reasoned ranking; explicit geographic conflicts excluded; flexible persona gets recent feed behavior |
| Search /explore | Guest or customer | URL-backed filter drawer → parseCustomerSearchParams → PostgreSQL | Sort/page/load-more preserved; malformed parameters fail validation |
| Detail /jobs/:slug | Public eligible job | Safe full description, canonical slug, company, source salary and dates | Official external application; 410 closed or 404 hidden/ineligible |
| Apply | Valid official URL | Open employer URL; bounded click event | Employer owns application; event never proves submission |
| Save /saved | Verified account; guest prompt otherwise | Shared SavedJobsProvider → own saved_jobs; pending_save can continue after onboarding | Persistent bookmark; closed/hidden references show unavailable; retry failed request |
| Browse companies | Guest or customer | Directory filters → active public company projection → company-specific eligible jobs | Company profile or 404; no inactive private company data |
| Share | Public detail | Copy canonical public URL or display copy fallback | No private token URL included |
| Report | Valid listing, bounded guest/user rate | submitCustomerJobReport → pending report → administrator review | Safe confirmation; duplicate/rate rejection where applicable |
| Update preferences/profile | Own verified account | Validated PUT/PATCH with ownership-scoped PostgreSQL state | Future recommendations change; cannot edit another user's private state |
| Logout/settings | Existing own session | Better Auth session revocation; account/session controls | Guest view and private-route redirect; no self-assigned role |

Related APIs are fully catalogued in [08](08-INTERNAL-API-REFERENCE.md); exact stage files/functions are mapped in [04](04-CODEBASE-MAP.md). Each asynchronous path additionally passes through the task/worker tables in [17](17-WORKERS-SYNCHRONIZATION.md).
` + await diag("37-SAVED-JOB-FLOW");

docs[9] = `# External services and ATS connections

The application consumes public ATS listings, never an employer application-submission API. Resend sends identity email; Google Fonts supplies Inter. Cloudflare is the prepared web runtime adapter, not evidence of an existing production deployment.

## Provider contracts

| Provider | Actual listing endpoint construction | Mapping file | Important distinctions |
| --- | --- | --- | --- |
| Greenhouse | https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true | ${src("server/ats/extraction/greenhouse.ts")} | Jobs envelope; stable posting ID; entity-decoded content, offices/departments; do not substitute updated_at for publication date |
| Lever Global | https://api.lever.co/v0/postings/{site}?mode=json plus bounded pagination | ${src("server/ats/extraction/lever.ts")} | Array pages; text/categories/lists/hosted and apply URLs; supported salaryRange fields |
| Lever EU | https://api.eu.lever.co/v0/postings/{site}?mode=json plus bounded pagination | Same lever adapter, explicit eu region | Distinct hostname and board identity; do not silently use Global for EU |
| Ashby | https://api.ashbyhq.com/posting-api/job-board/{board}?includeCompensation=true | ${src("server/ats/extraction/ashby.ts")} | Published/listed postings, secondary locations, explicit workplace/employment/publication fields, base compensation tiers |

Canonical endpoint generation, URL patterns, supported regions and capabilities live in ${src("src/shared/ats.ts")} providers, boardConfig and apiEndpoint. The shared ${src("server/ats/extraction/engine.ts")} adapters registry drives extractJobs; connection testing uses ${src("server/ats/tester.ts")} testConnection. The connection-receipt module binds successful previews to actor/configuration.

## HTTP, limits and failures

${src("server/ats/http.ts")} requestAtsJson allows only the four approved API hosts, HTTPS, no URL credentials/nonstandard ports, credentials omitted and redirects manual/blocked. It bounds time/bytes, validates status/content type/JSON and preserves Retry-After as structured retry information. Extraction has overall duration/page/identity limits and provider mappings distinguish excluded, skipped, invalid and complete snapshots. Interactive requests do not imply infinite retries; durable retry policy belongs to the synchronization worker. Provider rate limits are not treated as unlimited or guaranteed numerical quotas.

## Official documentation

Read on 6 December 2026 for contracts; that read is not a fresh live-company ingestion claim:

- [Greenhouse Job Board API](https://docs.greenhouse.io/job-board.html): public job GETs; application submission is a separate authenticated operation unused by DirectApply.
- [Lever postings API](https://github.com/lever/postings-api): public posting feeds and regional endpoint documentation.
- [Ashby public posting API](https://developers.ashbyhq.com/docs/public-job-posting-api): published jobs and optional compensation response.

Current code is authoritative for which fields/capabilities are consumed; provider documentation can evolve independently. Inspect the preserved field mapping documents before changing an adapter.

## Verified company history

[Sanitized live evidence](API-EXAMPLES/historical-company-verification.json) records actual historical Cloudflare, Spotify, Notion and Prima career/API verification with timestamps/status/counts. These were December 2–3 QA requests, not a guarantee those boards still behave identically. No live company requests or imported production records were needed for this documentation task.

Original private source captures are not copied. Public representative job samples and source-normalized comparisons are retained in [trace examples](API-EXAMPLES/historical-provider-traces.json). The per-stage lineage and its missing-evidence boundaries are explained in [10](10-COMPLETE-DATA-FLOW.md).
`;

docs[10] = `# Complete job data flow

The data path is shared by administrator ingestion and background synchronization. Public screens do not query ATS providers directly.

| Stage | Source and operation | Input → output | Persistence / failure boundary |
| --- | --- | --- | --- |
| Board identity | src/shared/ats.ts boardConfig / apiEndpoint | Verified provider/site/region → approved endpoint | company_boards; bad config rejected before HTTP |
| HTTP | server/ats/http.ts requestAtsJson | Bounded GET → validated JSON | No private keys required for supported public feeds; typed failure |
| Extraction | server/ats/extraction/engine.ts extractJobs and provider map | Provider fields → NormalizationInput plus summary/observed IDs | Completeness, invalid/excluded counts and warnings retained |
| Preview | server/normalization/temporary.ts; extraction/preview.ts | Actor-bound extraction → bounded expiring preview | Private temporary state; expiry or restart can require refetch |
| Normalize | server/normalization/engine.ts Normalizer.normalizeJob | Original fields + rule snapshot → NormalizedJob/provenance | Unknowns/warnings preserved; source dates not invented |
| Ingest | server/jobs/repository.ts createJobRepository | Stable source identity + normalized record → inserted/updated/unchanged job | Atomic child rows, payload and ingestion results; preserve UUID/discovery |
| Duplicate review | server/jobs/duplicate-management.ts createDuplicateManagement | Candidate + administrator decision → reversible canonical/suppression state | Source job identities retained |
| Effective values | server/jobs/effective.ts resolveEffectiveJob / refreshEffectiveJobs | Normalized source + active typed overrides → indexed effective projection | Overrides survive source refresh; sanitized description |
| Publication | server/jobs/management.ts createJobManagement; effective.ts validateJobForPublication | Versioned action → visibility and audit | Invalid title/URL/description/state cannot publish |
| Eligibility | server/customer/eligibility.ts CUSTOMER_ELIGIBLE_SQL | Active company and eligible job/projection → public candidate | Additional blocking-review and application URL checks |
| Discovery | server/customer/search.ts searchPublicJobs; matching.ts getPersonalizedRecommendations | Query or own preferences → safe ranked/paged cards | Public fields only; no raw payload or notes |
| UI | src/components/customer/JobCard.tsx; customer/JobDetailPage.tsx | Public projection → cards/full details | Missing/closed job gets appropriate unavailable state |
| Application | Official apply URL; recordJobApplyClick | Customer navigation → employer website and optional click event | Employer controls application; no auto-apply |

## Real record trace boundaries

[Historical provider traces](API-EXAMPLES/historical-provider-traces.json) contains at least one sanitized public sample for each available Greenhouse/Lever/Ashby company: external ID, extracted title/location, normalized values/provenance and historical verification time. [Historical source/database reconciliation](QA-REPORTS/historical-reconciliation-summary.json) preserves measured matching/count outcomes.

Raw provider response bodies remained in private QA capture storage outside this repository. This handover does not fabricate an original raw body, current database row, current public JSON or screenshot for an earlier job whose full lineage cannot be verified now. Use the source ID, board/company verification record and replay tools on a fresh isolated live-QA dataset to re-establish complete row-to-screen lineage. Synthetic empty screenshots are identified separately. This historical lineage limitation is explicit handover debt, not a passed end-to-end trace.
` + await diag("14-COMPLETE-JOB-DATA-FLOW");

const business = [
  ["BR-001", "Only active eligible company/board work is scheduled", "Prevent scraping disabled organizations", "server/sync/company-schedules.ts", "createCompanyScheduleRepository", "company status, board connection/enabled, schedule"],
  ["BR-002", "Board plus external source ID identifies a stored ATS job", "Preserve stable references across updates", "server/jobs/repository.ts", "createJobRepository", "jobs board_id/external_job_id/id"],
  ["BR-003", "Source update/publication and first discovery dates remain distinct", "Accurate freshness and provenance", "server/jobs/repository.ts", "createJobRepository", "source_published_at/source_updated_at/first_seen_at"],
  ["BR-004", "Active administrator overrides take precedence over source data", "Protect deliberate corrections", "server/jobs/effective.ts", "resolveEffectiveJob", "job_overrides and job_effective_values"],
  ["BR-005", "Publication requires usable title, description, apply URL and safe state", "Avoid invalid public vacancies", "server/jobs/effective.ts", "validateJobForPublication", "visibility_status/source_status/admin_blocked/duplicate_suppressed"],
  ["BR-006", "Public discovery is a safe eligible projection, never raw source/private state", "Customer privacy and publication boundary", "server/customer/eligibility.ts", "CUSTOMER_ELIGIBLE_SQL", "is_customer_eligible, active company, effective apply URL, blocking issues"],
  ["BR-007", "Failed/partial source snapshots cannot confirm missing-job closure", "Prevent provider failures deleting availability", "server/sync/worker.ts", "createSyncWorker", "sync observations and snapshot completeness"],
  ["BR-008", "Mass disappearance and empty snapshots trigger conservative protection", "Prevent accidental mass closure", "server/sync/worker.ts", "createSyncWorker", "missing confirmations/hours, anomaly approval"],
  ["BR-009", "Reappearance reuses source job identity without overriding admin visibility", "Preserve bookmarks and editorial control", "server/sync/worker.ts", "createSyncWorker", "source_status and missing counters"],
  ["BR-010", "Remote is not automatically worldwide; explicit conflicts are excluded", "Avoid false geographic compatibility", "server/customer/matching.ts", "getPersonalizedRecommendations", "effective remote eligibility and preferred locations"],
  ["BR-011", "Saved rows are user/job unique and ownership scoped", "Prevent duplicates and cross-user disclosure", "server/customer/saved-jobs.ts", "createSavedJobsRepository", "saved_jobs user_id/job_id"],
  ["BR-012", "Closed/restricted saved jobs retain references with unavailable presentation", "Avoid bookmark data loss", "server/customer/saved-jobs.ts", "createSavedJobsRepository", "saved_jobs and eligibility"],
  ["BR-013", "Live role/session state is checked on protected requests", "Revocation must take effect server-side", "server/authorization.ts", "createAuthorization", "session expiry, current role, verified/banned state"],
  ["BR-014", "Signup cannot choose administrator role", "Prevent privilege escalation", "server/auth.ts", "createApi", "user role default and hooks"],
  ["BR-015", "Bounded retry/lease fencing rejects stale worker writes", "Reliable multi-process recovery", "server/sync/worker.ts", "fence", "attempt IDs, lease expiry and task state"],
  ["BR-016", "Application clicks do not mean applications submitted", "Honest analytics", "server/customer/job-detail.ts", "recordJobApplyClick", "job_application_clicks"],
  ["BR-017", "Classification corrections stay protected until explicit release", "Preserve administrator intent", "server/intelligence/engine.ts", "classify", "classification_overrides"],
  ["BR-018", "Operational alerts currently use in-app notifications only", "Do not promise unconfigured channels", "src/shared/admin.ts", "adminInput", "notifications=in_app"],
  ["BR-019", "Retention is bounded operational cleanup, not blind monthly job deletion", "Preserve stable jobs, saved references and audit", "server/imports/worker.ts", "createOperationsWorker", "configured artifact and operational retention"],
  ["BR-020","Import an unseen ATS job only when its publication time is within 24 hours and the classifier assigns an enabled import role","Limit new records while maintaining existing vacancies","server/jobs/repository.ts","createJobRepository","board_id/external_job_id/source_published_at/excluded_records"],
];
await mkdir(`${base}/DATABASE-REFERENCE`, { recursive: true });
await writeFile(`${base}/DATABASE-REFERENCE/business-rules.json`, JSON.stringify(business.map(([id, rule, reason, file, fn, fields]) => ({ id, rule, reason, file, function: fn, fields, verification: "Source-inspected; see affected regression and current known issues" })), null, 2));
docs[11] = `# Critical business rules

This registry links invariants to executable implementations. Exceptions must be deliberately reviewed and tested, not inferred from an illustration.

| ID | Rule | Reason | Implementation | Data |
| --- | --- | --- | --- | --- |
${business.map(([id, rule, reason, file, fn, fields]) => `| ${id} | ${rule} | ${reason} | ${src(file)} · ${fn} | ${fields} |`).join("\n")}

Verification is source inspection plus the associated tests in the feature matrix; it is not an assertion that every invariant passed a new test during documentation. Relevant test categories are ingestion, job-management, synchronization, customer discovery/completion, admin security and intelligence. Numerical defaults can be changed by validated database settings; consult their schema/validators before assuming production values.

Exceptions: manual jobs have no fabricated ATS identity; a valid partial snapshot can ingest accepted rows without permitting missing-job closure; unavailable bookmarks retain stable references while redacting inaccessible job information. Explicit manual closure and authorized publication decisions are separate from source observations. Read [known issues](QA-REPORTS/KNOWN-ISSUES.md) before interpreting a failing test as a business-rule change.
`;

docs[12] = `# Universal normalization and job intelligence

${src("server/normalization/engine.ts")} Normalizer consumes a versioned RuleSnapshot and NormalizationInput, producing NormalizedJob with original values, interpreted fields, warnings, invalid fields and provenance. The engine is deterministic and shared by preview, ingestion, re-normalization and workers.

## Transformation pipeline

- Title/role/category/seniority use configured taxonomy and prioritized rule matches. Do not classify Product Marketing Manager as Product Manager merely because words overlap.
- Departments/teams retain structured source evidence and configured aliases.
- Location normalization handles multiple source locations and country/region aliases, preserving unresolved city/state data as warnings instead of inventing geography.
- Workplace is distinct from remote eligibility. Remote restrictions require explicit evidence; unknown remains unknown.
- Employment, contract and hours use field-specific mappings.
- Description HTML is sanitized with the owned allowed-content policy; text derives from sanitized content.
- Date parsing distinguishes source publication/update and extraction/discovery. Missing publication dates stay null.
- Salary parsing accepts validated structured ranges or conservative complete currency/range/period strings. Ambiguous text is preserved with a warning; bonus/equity is not silently reported as base salary.
- Quality classifies valid/needs_review/invalid with blocking issues. Unknown optional fields are not a reason to fabricate a value.

Actual transformations are distributed across normalization/classification.ts, locations.ts, employment.ts, values.ts, description.ts and quality.ts. Their exact signatures and callers are in [the module reference](04-CODEBASE-MAP.md).

## Representative controlled inputs

| Input | Interpretation | Qualification |
| --- | --- | --- |
| USD 150,000 - 190,000 per year | USD minimum/maximum, annual period | Complete accepted salary syntax in values.ts |
| Ambiguous compensation without currency/period | No fabricated numeric salary | Original preserved; warning/review |
| Remote without geography | Remote workplace, unknown eligibility | Not automatically worldwide |
| Product Designer with Figma/prototyping | Digital design evidence | Classification configuration decides scores |
| Product Designer with CAD/SolidWorks/manufacturing | Industrial evidence and exclusions | Disambiguation uses title/context/skills, not bare title overlap |

Examples describe executable contracts and controlled test coverage, not new live vacancy observations.

## Administration and reprocessing

Use /admin/normalization for versioned categories/roles/rules, test a rule in the playground, inspect warnings, then re-normalize deliberately. APIs validate optimistic versions and save rule-version history. Updating a rule does not imply every old job instantly changes; explicit re-normalization/backfill applies later. Active typed job overrides remain independent.

Job Intelligence is a related additional subsystem: role families, directional related roles, aliases, skills, classification rules and deterministic classification evidence. ${src("server/intelligence/engine.ts")} classify/extractSkills and the classification worker use the same configuration. Protected corrections, backfill impact preview, retry tasks and CSV are managed inside /admin/intelligence. Classification confidence/coverage is not independently measured production accuracy.
` + await diag("18-NORMALIZATION-ENGINE");

docs[13] = `# Administrator application

The administrator application is selected by App.tsx and implemented in AdminApp.tsx/AdminLayout.tsx. Every protected document/API must pass live server authorization; sidebar visibility is not permission.

| Module | Routes and source | Services / persistence | Main workflow and customer effect |
| --- | --- | --- | --- |
| Dashboard | /admin/dashboard; Dashboard.tsx | companies/dashboard, jobs statistics, sync/monitoring aggregates | Database counts and safe aggregate customer engagement |
| Companies | /admin/companies and details/new/edit | companies.ts/repository; companies and schedules | Curate ownership and status; inactive companies excluded publicly |
| Integrations/extraction | /admin/integrations; BoardWorkspace | ats/service, tester, extraction | Test provider, verify config, fetch and preview; no direct customer publication |
| Normalization | /admin/normalization | normalization/service, engine and version tables | Preview interpretation and reprocess; preserve overrides |
| Jobs/manual/details | /admin/jobs, /new, /:id/edit, /:id | management-service, management, effective | Manual input, publication, hiding and correction affect public projection |
| Duplicates/quality | /admin/jobs/duplicates and /review | duplicate-management, review issues | Suppress duplicate visibility; retain source identities |
| Reports | /admin/jobs/reports | management-reports; job_reports | Review bounded user/guest issues with versioned audit |
| Synchronization | /admin/sync | sync services, company schedules, sync_runs/workers | Company scheduling, queue actions and history; async ingestion/lifecycle |
| Bulk import | /admin/companies/import and batch/history | imports repository/worker | Explicit confirmed row work; idempotent company creation/results |
| Monitoring | /admin/monitoring | monitoring repository, snapshots and in-app alerts | Observe workers, source freshness, queue, quality and errors |
| Users/audit/settings | /admin/users, /audit-logs, /settings | admin service/repository, auth audit | Restricted account actions, last-admin protection and validated settings |
| Job Intelligence | /admin/intelligence and section/detail patterns | classification configuration/worker; taxonomy/skill/rule tables | Versioned classification, protected corrections and explicit backfills |

Source paths are complete in [04](04-CODEBASE-MAP.md); every REST operation is in [08](08-INTERNAL-API-REFERENCE.md). Shared Page, FeedbackNotice, RecordDetails, RowActions and useConfirmDialog compositions preserve loading/error states, focus and keyboard behavior. Handle 409 by reloading the current version; do not retry stale writes blindly. Do not publish on behalf of a source solely because extraction succeeded.

[Admin screenshot](SCREENSHOTS/admin-dashboard.png) and [companies screenshot](SCREENSHOTS/admin-companies.png) use dedicated fixture accounts. The navigation label planned metadata is historical copy; explicit routed modules above are implemented. New unknown routes still receive the designed not-found behavior.
`;
docs[14] = `# Customer application

CustomerApp.tsx composes CustomerSessionProvider, SavedJobsProvider, public/adaptive layouts and ProtectedCustomer. Mobile and desktop navigation are in ${src("src/components/customer/CustomerNavigation.tsx")}. Admin identities are redirected appropriately rather than being granted another authentication system.

| Screen | Route | Source | API / state |
| --- | --- | --- | --- |
| Landing/auth | /, /login, /signup, recovery/callback routes | src/App.tsx | Better Auth and safe redirect helpers |
| Onboarding | /onboarding | OnboardingPage.tsx | Own /api/customer/onboarding and /complete |
| Home | /home | CustomerHomePage.tsx | Recent/public feed and authenticated recommendations |
| Explore | /explore | ExplorePage.tsx | /api/jobs, filters, suggestions; URL state |
| Job details | /jobs/:slug | JobDetailPage.tsx | /api/jobs/:slug; apply-click/report |
| Saved | /saved | SavedJobsPage.tsx; lib/customer/saved.tsx | Own saved-jobs list/status/save/delete |
| Company directory/profile | /companies and /companies/:slug | CompaniesPages.tsx | Public company directory/profile and filtered jobs |
| Profile/edit/preferences/settings | /profile and subroutes | ProfilePages.tsx | Own customer profile/preferences/account and auth settings |
| Legal | /privacy, /terms | LegalPages.tsx | Existing policy content; approval/completeness not independently established |

All paths above use the actual source tree under src/customer except the shared App/auth and lib components. FoundationPages is a facade exporting current concrete screens; its filename does not mean those screens are empty placeholders.

## Shared database selection

Public services join active companies, permanent jobs and effective values; CUSTOMER_ELIGIBLE_SQL enforces the public boundary. Cards expose public title/company/location/compensation/discovery information and official apply links. Private raw source payloads, administrator notes, authentication secrets and another customer's preferences/bookmarks never belong in these responses.

Profile/preference calls are ownership-scoped using the validated actor and database policies. Saved records retain stable job IDs; hidden/closed availability changes the presentation, not ownership. A guest can browse public details and companies; saving prompts login and resumes an intended pending save after required onboarding.

Search and matching behavior is in [18](18-SEARCH-MATCHING.md); action-by-action connections to administration are in [15](15-ADMIN-CUSTOMER-CONNECTION.md). Shared customer controls and feedback reuse the central design system.
`;
docs[15] = `# Administrator and customer connection

These are separate route/layout surfaces in one codebase, with one Better Auth identity system, shared services, owned primitives and the same PostgreSQL model. Administrators mutate source/configuration/editorial state; customers read a constrained projection and mutate only their own preferences/bookmarks or bounded engagement events.

| Administrator action | Service / data | Customer effect | Timing and cache |
| --- | --- | --- | --- |
| Create company | companies repository writes company/schedule | Public directory follows active/company projection policy; no invented jobs | Committed API state; no automatic publication implied |
| Import jobs | job repository and relationships/private payload | Only publication/quality-eligible records appear | Import transaction then async classification where queued |
| Publish/hide/restore | management.action, visibility and audit | Discovery, details, sitemap and availability reflect effective eligibility | Subsequent request; public cache invalidated in handling process |
| Update/override job | management and refreshEffectiveJobs | Effective title/description/search attributes change | Transactional projection; source remains distinct |
| Deactivate company | company state/guards | Excluded from public company/job eligibility and future scheduling | Request reads current company state; other-process cache can remain briefly |
| Suppress duplicate | duplicate-management, canonical links | Suppressed source cannot reappear merely on import | Explicit reversible admin decision |
| Source closes/reopens | sync worker reconcile, observations and source_status | Closed detail 410/no active JobPosting; saved reference stays; reopen still respects editorial state | Async after accepted complete snapshots and confirmation rules |
| Change normalizer/taxonomy | versioned rules/config | Existing jobs require deliberate reprocessing to adopt rules | Preview/backfill/re-normalize, not claimed instant global rewrite |
| Change schedule/settings | company schedules/sync settings | Later workers use new bounded operational policy | Next applicable poll/cycle |

## Cache precision

server/customer/cache.ts uses a bounded 10-second process-local cache and epoch invalidation. Successful administrator mutations pass invalidatePublicDiscoveryCache in the serving process. This is not a distributed invalidation bus; another worker/isolate can retain a value until its expiry. Do not document guaranteed push updates or instant cross-process consistency.

## Customer writes and administrator visibility

Registration/profile/preferences update own identity/customer tables; aggregate customer metrics do not expose individual saved lists. Saving/removing writes own saved_jobs. Application navigation may record job_application_clicks but does not prove submission. Reports enter job_reports and are visible to authorized review; submitted report details are protected during review and review notes/version are tracked. The dashboard displays safe aggregates; it is not permission to disclose private profiles or bookmarks.

The lifecycle and safe-field projection contracts are shared between all screens and APIs, not duplicated in the UI.
` + await diag("05-ADMIN-CUSTOMER-CONNECTION");

docs[16] = `# Authentication and security

${src("server/auth.ts")} createApi configures Better Auth 1.7.29, the Admin role plugin, Kysely PostgreSQL identity schema, forced user role on signup, required email verification and reset/session behavior. ${src("server/authorization.ts")} createAuthorization provides requireAuth and requireAdmin. It reads the signed session and then joins current session/user rows on each protected call with cookie caching disabled.

## Session and mutation policy

- Seven-day session expiry and one-day update age are configured; revoked/expired/impersonated sessions fail live checks.
- Email verification is required. Current unexpired bans and unverified identities are denied.
- HttpOnly, SameSite=Lax cookies are configured; Secure is enabled for an HTTPS canonical origin.
- Mutating protected requests require exact canonical Origin. Better Auth's CSRF/origin checks are enabled.
- Sign-in is limited to five attempts per ten seconds; signup ten per minute; verification/reset requests three per minute. Additional domain operation limits are in their handlers and database rate-limit rows.
- Signup and update hooks reject role/ban-field privilege escalation. The Better Auth Admin plugin's account-operation endpoints are explicitly blocked in both HTTP dispatch and server API hooks; trusted application user management uses its own guarded service.

## Authorization matrix

| Actor | Public jobs/companies | Own preferences/bookmarks | Administrator routes/APIs | Queue/source writes |
| --- | --- | --- | --- | --- |
| Guest | Eligible public projection | No; session inspection returns guest state | Denied or login redirect | No |
| Verified customer | Eligible public projection | Own records only | 403 | No |
| Verified administrator | Public projection and authorized admin views | Not authority to browse arbitrary private customer state | Current role, Origin and operation validation | Through guarded services only |
| Background worker | No browser login required | No unrelated customer access | No browser permission inferred from database role | Dedicated directapply_worker privileges and fenced operations |
| Scheduler | Same private worker boundary | No unrelated customer access | Not a web administrator | Eligible durable task creation, locks and heartbeat |

## Administrator creation and recovery

The trusted operator uses scripts/admin-role.mjs with private owner/role-manager access. First inspect by email or UUID, then confirm the exact UUID/email for role assignment. Never create a public default password or grant roles from client-controlled profile input. User management protects the last usable administrator; investigate recovery with authorized infrastructure access and audit the operation. Mail/reset delivery still requires verified production credentials/domain.

## Input and data protections

Parameterized queries, explicit validators, optimistic versions, database constraints/write guards, safe HTML sanitization and public projections are the existing controls. requestAtsJson rejects arbitrary hosts, private-network endpoint substitution and redirects. CSV export handles formula injection; uploads are bounded. secureResponse sets no-store, Vary Cookie, nosniff, DENY framing, referrer and capability policy. The complete behavior is defined by source/tests, not a claim of an independent penetration test or legal certification.

Two-factor authentication remains intentionally absent. Production gateway/origin-bypass, external alert delivery, disaster recovery, deployment secrets and full security release review remain unverified. New Node adapter smoke failures are recorded separately. Never weaken authorization to make a test pass.
` + await diag("47-AUTHORIZATION-FLOW");

docs[17] = `# Workers, queues and synchronization

Start the independent Node process with npm run sync:worker and private SYNC_DATABASE_URL. npm run sync:scheduler invokes the same entry point with --scheduler. A normal worker also schedules/dispatches within its loop; database locks/unique intents prevent duplicate execution when processes coexist. Do not assume a separate scheduler must always be deployed twice or that Cloudflare request workers can host these perpetual loops.

## Queue contracts

| Queue / intent | Producer | Consumer / handler | Payload and effects |
| --- | --- | --- | --- |
| board-sync / sync_runs | Company schedule or administrator Sync Now | createSyncWorker dispatch/claim/processTask/settle | run_id; board config/context, fenced attempt, shared extraction/normalization/upsert, observations/lifecycle/history |
| admin-operations / admin_tasks | Confirmed imports and administrative operations | createOperationsWorker dispatch/tick | task identity; validated stored payload, chunks, actor rechecks, retry and result/audit |
| Classification queue / classification_tasks | Shared job persistence and explicit backfills/reprocess | createClassificationWorker dispatch/tick | Job/task identity; deterministic classify, evidence/mappings/skills, protected overrides |

The exact classification queue name is exported as classificationQueue by server/intelligence/worker.ts; exact producer/consumer symbols and SQL dependencies are in the source inventory. The persistence intent is separate from pg-boss message binding so interrupted dispatch can recover idempotently.

## Scheduling and defaults

Company daily schedule defaults are enabled, Asia/Kolkata, 09:00 and 21:00; these are seed/input defaults, not a claim every existing company uses them. Scheduling moved to company schedules; the per-board sync read endpoint explicitly tells mutations to use the company endpoint.

syncDefaults in src/shared/sync.ts: poll 60 seconds, global concurrency 3, provider concurrency 2, request timeout 10 seconds, maximum attempts 4, missing confirmations 2 plus six hours, mass-disappearance threshold 50 percent, publication policy draft, empty-snapshot protection true and retention/log defaults 90 days. Initial retry delays are 5/15/60 minutes, subject to validated settings and provider Retry-After. Current database settings override defaults.

scripts/sync-worker.mjs uses a pool maximum of 24, sets role directapply_worker, heartbeats every 15 seconds and drains bounded work after SIGTERM/SIGINT. Configure host shutdown grace and connection budgets deliberately. sync:health checks active heartbeats, expired attempts and scheduler recency; it does not certify external alert delivery or backup success.

## Safety and recovery

Durable intents, pg-boss claims, distributed board/provider/global limits, advisory locks and fenced attempt IDs prevent concurrent stale writes. Source jobs preserve identity/discovery and active overrides. Complete snapshots can advance absence reconciliation; partial/failed responses cannot confirm missing-job closure. Empty/mass-reduction anomalies need configured confirmation/approval. Reappearing identities reopen source state while visibility, duplicate suppression and corrections remain independent.

Run history, observations, results, worker heartbeat and operational alerts make failures inspectable. Explicit cancel/retry/approval/priority calls are administrator-protected. Repeated failure eventually produces a failed task rather than unlimited hidden retries. Adding workers requires measured connection/provider capacity and recovery tests; increasing process count is not proof of throughput.

Temporary previews, import artifacts, queue/history and log retention are bounded operational policies. No monthly deletion of active jobs, saved references or required audit records is authorized by this handbook.
` + await diag("43-AUTOMATED-SYNCHRONIZATION");

docs[18] = `# PostgreSQL search and deterministic matching

Explore parses URL state with src/shared/jobs-discovery.ts parseCustomerSearchParams. server/customer/search.ts searchPublicJobs builds bounded parameterized PostgreSQL queries over the public eligibility projection. Search uses the implemented full-text/trigram/alias strategy and effective fields; no vector database, external search cluster or AI ranker is required.

Filters cover query, roles/company, geography, workplace, employment, seniority, discovery window and salary where supported. Multiple locations must not duplicate jobs. Suggestions/facets/recent feeds are separate bounded reads. Sorting options and bounds come from the shared parser; malformed/repeated/oversized parameters are validated rather than interpolated into SQL. Existing migrations define search, trigram, eligibility and discovery indexes; inspect actual EXPLAIN plans before adding speculative indexes.

## Personalized ranking

server/customer/matching.ts getPersonalizedRecommendations loads own profile/preferences and current customer_matching_settings. It resolves role mappings, related roles/families/custom titles/categories and effective remote geography. Explicit location conflicts are excluded; unknown values may move to broader results rather than count as exact compatibility.

Default weights in src/shared/jobs-discovery.ts: role 40, location 25, workplace 15, employment 10, experience 5 and freshness 5. Freshness points are 5 within 24 hours, 4 within three days, 3 within seven, 2 within fourteen and 1 within thirty. Related-role factor 0.7, family 0.55, category 0.35, custom-title 0.85, minimum recommendation score 25. Database-configured values can differ.

The code accumulates totalEarned and totalApplicable for relevant preference dimensions and returns round((earned/applicable) × 1000) / 10. Freshness is capped at its weight. Below-threshold matches are removed when more than freshness applies. Exact and broader groups are separate. Tie breaks are score descending, discovery timestamp descending, UUID descending. Result explanations are deduplicated and limited to four. Cursor pagination is opaque; do not construct it in the UI.

Persona A design/US/UK and Persona B senior engineering/Canada/Germany should rank genuinely supported roles/location/workplace. Persona C entry-level India must not receive US-only remote as confirmed compatible. Persona D unrestricted/open roles follows flexible recent behavior. These requirements are controlled fixtures in the customer suites, not an independent human relevance study.

To change ranking: inspect the factor branches, relevant SQL candidate bounds and shared weights validator together, add a discrimination/geographic test, compare deterministic ordering and remeasure query plans. Do not alter only UI labels or silently broaden hard geography constraints.
` + await diag("35-PERSONALIZED-MATCHING");

docs[19] = `# Design system and interface conventions

Shared TabsList navigation wraps onto additional rows, uses automatic height and visible overflow, and does not create a horizontal or vertical scroll container. TabsTrigger labels can wrap within the available width. This behavior is owned by src/components/ui/tabs.tsx and applies to primary and record-detail tabs, including Job Intelligence. Tab selection and keyboard behavior remain Radix-managed.

The editable source of truth is ${src("src/theme.css")}; /design-system is the interactive reference. Tailwind 4 maps semantic variables; locally owned shadcn components live in src/components/ui. Public/auth/admin/customer controls compose these primitives. Administrator desktop density and customer mobile layouts share Inter, color tokens, accessible focus and semantic controls.

## Foundations and components

- Inter is the configured family for sans/serif/mono aliases; Google Fonts loading must be considered in offline tests.
- Colors are semantic foreground/background/card/popover/primary/secondary/muted/accent/destructive/success/warning/info, including sidebar/provider/environment tokens. Light/dark values belong in theme.css, not component dark-color overrides.
- Spacing uses --space-unit and section/field/inline roles; existing numbered compatibility dimensions preserve measured geometry. Typography uses central line-height/weight/metric tokens. Radius/shadow/layer/motion scales live in the theme.
- Button, Input, Textarea, Label, SelectField, Checkbox, Tabs, Card, Table, Dialog, AlertDialog, Sheet, DropdownMenu, Tooltip, Skeleton, Empty, Sidebar and other owned primitives provide states/behavior.
- Admin compositions: Page, SectionCard, InfoTip, FeedbackNotice, RecordDetails, RowActions and confirmation hooks. Customer compositions include navigation, job/company cards, search/filter/onboarding controls and Feedback states.
- Use semantic headings, labelled controls, visible keyboard focus, Escape dismissal/focus return and reduced-motion support. Existing tests measure selected touch targets/contrast; they do not prove complete WCAG conformance.

## Layout policy

Administrator registries emphasize four/five key data columns plus one final action, with full details in dedicated routes/shared Sheets. Search is left; filters/actions group right. Job Intelligence now uses a tabbed primary workspace, detail sheets, four primary metrics plus operational disclosure, and three desktop settings columns that reduce responsively. Tables have bounded scroll/wrapping; do not duplicate hidden data in the DOM to fake compliance.

Customer discovery favors mobile cards, filter drawers, clear unavailable states and a visible official application action. Breakpoints are actual CSS/Tailwind conditions rather than an invented new grid system; inspect desktop.css, intelligence.css and customer component classes before modifying behavior.

## Enforcement

npm run ui:check audits both administrator and all application TSX outside shared primitives. ESLint rejects literal palette classes, visual style attributes, local dark-color overrides, unjustified arbitrary classes and numeric duration/layer utilities. check-design-tokens rejects external raw dimensions, typography/layers, mixed raw-plus-variable values, local literal token definitions and undefined tokens. Structural breakpoint constants, intrinsic tracks, percentages and zero remain valid.

The [screen index](SCREENSHOTS/00-INDEX.md) identifies route, role, viewport and capture date. Images use an isolated synthetic database and dedicated QA accounts, not production customer information.
`;

docs[21] = `# Deployment, hosting and recovery status

**No production deployment is verified.** The existing intended production entry is server/worker.ts with wrangler.jsonc, Vite's dist assets, private Better Auth/email/database secrets and independent Node workers. Preserve the implementation rather than documenting a Next.js server that does not exist.

## Executable local and packaging commands

- npm ci and npm run dev: persistent private local PostgreSQL and Vite/shared API, mailbox 8025.
- npm run build: TypeScript and Vite production assets.
- npm run deploy:check: build plus Wrangler dry-run. Passed in Step 16; it does not contact an approved live deployment or prove hosted database/TLS operation.
- npm run test:worker: exact emitted Worker verification in isolated Miniflare/PostgreSQL; inspect current results before release.
- npm run db:migrate: trusted owner/operator DATABASE_URL; transactional ordered migrations and advisory migration lock. Test clean and upgrade paths and create a verified backup before approved hosted changes.
- npm run sync:worker / sync:scheduler / sync:health: private dedicated SYNC_DATABASE_URL and persistent Node host.
- node scripts/start-web.mjs: newly prepared Node alternative, **incomplete verification**. It is not an npm start command or a verified container server.

## Infrastructure that is absent or unverified

No Dockerfile, Compose stack, reverse-proxy configuration, persistent container volume, CI workflow or provisioned production host was found in the snapshot. Docker CLI was unavailable. Diagrams for those areas are explicitly proposals. Do not run invented docker compose commands from an illustration.

No successful database backup/restore drill, encrypted off-host backup destination, configured backup retention/delivery, production rollback rehearsal or tested external notification channel is established. PostgreSQL tools downloaded privately during Step 16 are not a backup implementation. A restore procedure cannot be claimed tested until the actual schema/data/roles and application startup are verified against a separate database.

## Approval and migration sequence

For an authorized future release: choose a compatible host and region using current measured capacity/prices; provision least-privilege database/web/worker logins; test TLS and network access; configure canonical HTTPS origin and verified email delivery; establish encrypted off-host backup and restore rehearsal; apply reviewed backward-compatible migrations; package versioned artifacts; deploy only after explicit approval; run production smoke checks and monitor heartbeats/queue/freshness/errors. Keep a previously working compatible artifact. Stop unsafe processing before recovery; do not assume schema downgrade is safe.

Moving hosting requires preserving PostgreSQL identity/history/overrides/customer state and queue semantics, copying only authorized secrets through a secure channel, selecting an API adapter that actually passes runtime tests, ensuring continuous worker support and retesting canonical URLs/cookies/mail/SEO. Route separation uses /admin and customer paths on the same origin; a separate admin subdomain/gateway is not currently verified.

## Production indexing and policy

server/customer/seo.ts handles canonical public documents, eligible JobPosting and dynamic sitemaps. Closed jobs return unavailable/410 behavior and lose active markup; private routes must not be indexed. Do not fabricate source publication/expiry dates, directApply=true, search-engine indexing or employer authorization. Google Search Console/sitemap submission and any approved Indexing API use are future operator actions, not completed setup.

Costs, backup RPO/RTO and synchronization capacity remain measurements/decisions to finish in Step 16. Do not quote historical price estimates as current committed expenditure. External source references are preserved where relevant; no infrastructure was purchased here.
`;

docs[22] = `# Testing and QA evidence

Playwright covers browser/API/database integration with Desktop Chrome and Pixel 7 projects. Service scripts use disposable embedded PostgreSQL and actual repositories/engines. The emitted Cloudflare adapter has a separate Miniflare runtime verifier. Synthetic ATS failures are deliberate isolated fixtures, not proof that a live company feed was accessed.

## Commands and prerequisites

| Category | Command / files | Prerequisites and expected contract |
| --- | --- | --- |
| Lint/types/UI | npm run lint; npm run typecheck | Installed lockfile dependencies; source, token, role/semantic UI and formatting checks |
| Production assets | npm run build | Valid TypeScript; produces dist, no deployment |
| Browser regression | npm test; tests/*.spec.ts | Playwright browser and independent test ports; generated private QA secret |
| Separate full run | node scripts/step16-regression.mjs | App 5196, DB 55456, mail 8048 by default; avoids unrelated local QA |
| Auth/security | auth.spec, admin.spec, qa-security.spec | Live session, role, CSRF, revocation, reset, injection boundaries |
| Admin/companies/ATS | admin-foundation, companies, ats, extraction, providers | Source/config guards, stale versions, provider failures and shared UI |
| Normalization/ingestion/jobs | normalization*, ingestion, job-management | Stable identities, conservative transformations, typed overrides, safe publication |
| Sync/operations | synchronization, admin-completion; verify-sync scripts | Durable intents, leases, retries, lifecycle, CSV and monitoring |
| Classification | intelligence.spec; npm run test:intelligence | Deterministic evidence, protected corrections, CSV and backfill |
| Customers | customer, customer-discovery, customer-completion | Ownership, onboarding, search/geo/matching, bookmarks/lifecycle/report/SEO |
| Worker runtime | npm run test:worker | Built assets; disposable DB on verifier's isolated port; emitted Worker |
| Customer services | npm run test:customer; verify-step14-search.mjs; verify-step15-completion.mjs | Disposable DBs; fixture constraints and query checks |
| Hosted package | npm run deploy:check | Wrangler dry run, never approval to deploy |
| Schema documentation | node PROJECT_KNOWLEDGE/TOOLS/inspect-schema.mjs | Disposable PostgreSQL port 55460; exports schema only |

## Current observed results

The [QA register](QA-REPORTS/00-INDEX.md) retains exact command metadata and timestamps. The latest full Step 16 run: **263 passed, two failed, nine expected skips**. Both failures are the company API test expecting anonymous public company detail to be absent although the implemented public company endpoint returns 200. The mismatch is recorded and requires a scoped contract review; it is not automatically proof of a private-data leak.

Clean isolated npm ci, production dependency audit and deploy:check passed in the Step 16 preparation. The partial Node adapter verifier failed an expected-success authorization check after six earlier checks passed. Docker startup, backup restore, hosted production smoke, mail/alert delivery and complete launch readiness are not passed.

Historical design-system completion and customer rechecks are preserved with their own dates/scope. Do not sum repeated runs into unique test-case counts or overwrite later failures with older green reports. Browser screenshots in this handover establish rendering/route inspection only; they are not an independent full functional or accessibility pass.

## Running safely

Use a fresh QA database and dedicated fixture accounts. Never point destructive tests at a hosted production database or the persistent development cluster. If ports conflict, select the implemented QA environment overrides; do not kill another chat's server. Separate live-provider verification from controlled provider mocks and use limited legitimate requests. Scrub trace/cookie/header/private payload artifacts before sharing.
` + await diag("55-TESTING-REGRESSION-FLOW");

docs[23] = `# Project implementation and release status

Latest local dependency update: 9 December 2026. The original phase evidence snapshot is from 6 December 2026. Git HEAD is unavailable in this checkout; source hashes/timestamps identify inspected files. Existing historical documents contain phase-relative claims and must not override this current inventory.

| Phase | Scope / evidence | Status and remaining work |
| --- | --- | --- |
| 1 | React/Vite, PostgreSQL, ordered migrations; clean install/build evidence | Implemented and verified locally for recorded commands; hosting unverified |
| 2 | Better Auth and administrator guards; auth/admin suites | Implemented with regression coverage; no MFA; production email/secret setup unverified |
| 3 | Admin layout, dashboard, navigation | Implemented with browser evidence |
| 4 | Companies and schedule-aware writes | Implemented; current two public-detail expectation failures need review |
| 5–6 | ATS config/Greenhouse extraction | Implemented; historical live company verification retained; no new live claim |
| 7 | Deterministic normalization/versioned rules | Implemented and covered by dedicated tests |
| 8 | Storage, identity, child relations and deduplication | Implemented; schema introspected and historical ingestion tests preserved |
| 9 | Management, effective overrides, publication and duplicate review | Implemented with local regression coverage |
| 10 | Lever Global/EU and Ashby | Implemented; historical source verification, controlled provider tests |
| 11 | Persistent pg-boss queue, Node worker/scheduler and lifecycle | Implemented locally; production host reliability/capacity unverified |
| 12 | CSV import, monitoring, in-app alerts, users/audit/settings | Implemented locally; external alert delivery not configured |
| Additional job-intelligence phase | Taxonomy, aliases, relationships, skills, rules, classification/backfills | Implemented; shares number 13 in earlier admin material, distinct from customer Step 13 |
| Customer 13 | Auth, six-step onboarding, profiles/preferences and shell | Implemented with dedicated local evidence |
| 14 | Search, facets, filters, recommendations and deterministic weights | Implemented; historical performance optimizations preserved |
| 15 | Job/company details, saved jobs, reports, click events and SEO | Implemented with recent browser coverage; no real beta participation claimed |
| 16 | Final QA and production preparation | Partially implemented. Full regression has two failures; Node adapter smoke fails; Docker/CI/backups/restore/production launch remain absent or unverified |
| 17 | Centralized knowledge and handover | This documentation task; final validation report establishes its scope |

Local Supabase dependency removal: complete implementation uses provider-neutral database/migrations and existing persistent local PostgreSQL; obsolete frontend provider settings removed. Current verification and data-preservation results are in [POSTGRESQL-INDEPENDENCE.md](POSTGRESQL-INDEPENDENCE.md). Historical Step 16 counts above retain their original date; use the new report for this change's regression results. No hosted database was copied or deleted.

## Known issues and debt

See [QA-REPORTS/KNOWN-ISSUES.md](QA-REPORTS/KNOWN-ISSUES.md) for exact evidence and safe next steps. Important boundaries: process-local discovery caching is not a distributed invalidation system; backup/restore cannot be operated from a nonexistent script; no public production origin is established; missing Git history limits historical rationale/version references.

The task created documentation, schema/source inspection utilities and isolated rendering evidence; it did not silently fix application defects, change authentication, migrate production, deploy services or invent infrastructure.
`;

const decisions = [
  ["ADR-001", "Preserve React/Vite, not assumed Next.js", "Existing package, entry points and working route trees", "Framework replacement would require a separate authorized migration", "Next.js remains an illustrative/historical plan, not an implemented selection"],
  ["ADR-002", "One PostgreSQL system", "Identity, jobs, search and durable queue already share transactions/constraints", "Inferred rationale: fewer services and stable relational integrity", "Operate owner/web/worker privileges separately"],
  ["ADR-003", "Reuse Better Auth and current live role checks", "server/auth.ts and authorization.ts", "Avoid duplicate credentials/session systems; honor revocation", "Email delivery and secure origin configuration remain release gates"],
  ["ADR-004", "Separate UI surfaces in a shared codebase", "AdminApp and CustomerApp with shared owned primitives", "Inferred rationale: tailored UX without duplicating domain logic", "Separate layout does not replace server authorization"],
  ["ADR-005", "Use public provider adapters and conservative normalization", "providers registry and Normalizer", "Preserve unknowns/provenance and shared downstream contracts", "Provider terms and fields can change; verify actual ownership"],
  ["ADR-006", "Stable jobs plus reversible duplicate/editorial state", "Repository/effective/duplicate-management and migrations", "Protect bookmarks, discovery dates and administrator corrections", "More relational state; test ingestion and lifecycle together"],
  ["ADR-007", "Persistent pg-boss and independent Node processing", "Queue construction and worker implementations", "Reliable retry, fencing and scheduling outside HTTP request lifetime", "Requires persistent host and connection/capacity budgets"],
  ["ADR-008", "PostgreSQL deterministic search/matching", "search.ts, matching.ts, indexed effective projection", "Inferred rationale: explainable bounded ranking without extra paid services", "Need measured query plans and explicit unknown/geo handling"],
  ["ADR-009", "Single editable theme and owned shared UI", "theme.css, UI primitives and strict audits", "Consistent appearance/behavior and maintainable token changes", "Feature CSS must remain token-based; audit exclusions are narrow"],
  ["ADR-010", "Hosted deployment is a separate approved operation", "Existing DEPLOYMENT history and explicit Step 16 restrictions", "Avoid exposing unverified services or incurring unauthorized costs", "Docker/CI/backup design is still incomplete"],
];
docs[24] = `# Technical decisions and preserved constraints

Historical rationale is only asserted where source/documents establish it. Entries explicitly marked inferred describe a maintenance interpretation, not a fabricated original developer conversation. There is no available Git commit history to attribute decisions to authors.

| ID | Decision | Evidence/context | Rationale and alternative | Consequence |
| --- | --- | --- | --- | --- |
${decisions.map((d) => "| " + d.join(" | ") + " |").join("\n")}

Keep these decisions unless the user authorizes a scoped change backed by evidence. Replacing the stack, queue, identity model or publication invariants merely to match an illustration is not a routine documentation correction.
`;

const troubleshooting = [
  ["Cannot start app", "Node engine/dependencies or occupied port", "npm ci; npm run typecheck; inspect own listener/PID", "scripts/dev.mjs and package.json", "Use isolated configured ports; preserve persistent local PostgreSQL"],
  ["Missing hosted config", "Unset URL/secret/mail/database values", "Read .env.example names and adapter checks; never print values", "server/worker.ts; runtime-config.mjs", "Supply authorized private settings; do not use placeholders publicly"],
  ["Database unavailable", "Private URL, TLS, grants, role or connection limits", "Read-only select 1 with authorized tooling; sync:health", "migrate.mjs; authorization.ts; sync-health.mjs", "Fix network/credentials/least privilege; do not replace with owner runtime"],
  ["Migration failure", "Order/extension/grants/transaction conflict", "Inspect recorded schema_migrations and failed version", "scripts/migrate.mjs; migrations", "Test clean/replay in disposable DB; forward fix after backup, no blind reset"],
  ["Admin login denied", "Email unverified, banned, role changed or invalid session", "Inspect exact actor through admin:role; verify current session safely", "AdminLogin; authorization.ts", "Use trusted operator recovery and audit; never client role changes"],
  ["Customer login/onboarding loop", "Verification or safe next/progress/session mismatch", "Inspect own session and validated onboarding state", "session.tsx; OnboardingPage; customer/repository", "Retain draft/return target; correct the actual failed step"],
  ["ATS connection timeout/404/429", "Wrong site/region, provider response or rate limit", "Check approved host, verified board ownership and typed error", "ats/http.ts; tester.ts; shared/ats.ts", "Correct config/retest; respect Retry-After; no uncontrolled requests"],
  ["Extraction empty/partial", "Valid empty board, invalid records, response bounds or snapshot issue", "Inspect received/extracted/excluded/completeness separately", "ats/extraction/engine.ts", "Preserve existing jobs; do not force missing closure"],
  ["Normalization review/unknown", "Unsupported salary/date/location/title evidence", "Use playground and exact rule snapshot/provenance", "normalization/engine.ts and field modules", "Add reviewed alias/rule and explicit reprocessing; do not fabricate facts"],
  ["Import rejected/duplicate", "Stale version/private preview or stable source already exists", "Inspect run detail and board/external identity", "jobs/service.ts; repository.ts", "Re-preview current rules or accept unchanged result; do not create new IDs"],
  ["Job absent publicly", "Draft/hidden/closed/suppressed, inactive company or blocking issue", "Read job/effective projection and publication errors", "jobs/effective.ts; customer/eligibility.ts", "Fix intended publication/quality issue; do not bypass safe projection"],
  ["Search/ranking mismatch", "URL filters, effective remote fields, hard conflict or broad tier", "Compare exact filter params and own preferences; inspect plans safely", "customer/search.ts; matching.ts", "Use deterministic fixture; change bounded source logic with tests"],
  ["Saved job unavailable", "Closed/hidden listing or wrong account/session", "Inspect own saved list/status and listing availability", "customer/saved-jobs.ts; saved.tsx", "Preserve reference and truthful unavailable state"],
  ["Worker/queue stuck", "No heartbeat, pause, expired lease, failed attempts or provider limit", "npm run sync:health or local variant; read sync run/events", "sync/worker.ts; repository.ts", "Restore own service safely, allow lease recovery; explicit bounded retry"],
  ["Unexpected source closure", "Complete-snapshot threshold or anomaly decision", "Inspect observations, completeness, missing counters and approval", "sync/worker.ts reconcile", "Pause unsafe work and investigate; do not mass-republish blindly"],
  ["Monitoring stale/no external email", "Worker sampling stopped; external channel not implemented", "Check snapshot sample time and in-app alert state", "monitoring/repository.ts; shared/admin.ts", "Restore sampling; external delivery needs an explicit implementation/test"],
  ["Docker/backup/rollback command absent", "Step 16 unfinished infrastructure", "Inspect actual repository inventory and status", "21-DEPLOYMENT-INFRASTRUCTURE.md", "Do not execute invented commands; finish separately authorized preparation"],
  ["Build/lint or UI token failure", "Types, formatting or local visual constants", "npm run typecheck; npm run lint; inspect reported file", "theme.css; UI audit and ESLint", "Reuse existing token/component and rerun relevant browser checks"],
  ["Storage growth", "Payload/history/queue/event growth or indexes", "Read-only relation sizes and retention configuration", "Database schema; sync/import retention", "Measure before cleanup; never purge jobs/bookmarks without approved policy"],
];
docs[25] = `# Troubleshooting runbook

Use authorized read-only diagnostics first. Do not paste full connection strings, cookies, private profile responses or provider raw payloads into tickets or documentation.

| Symptom | Possible causes | Safe diagnostics | Source | Resolution and verification |
| --- | --- | --- | --- | --- |
${troubleshooting.map((r) => "| " + r.join(" | ") + " |").join("\n")}

## Decision tree: public job missing

1. Does the stable job exist? If no, inspect extraction/import run; do not fabricate an ID.
2. Is its company active and source available? If no, investigate intended state.
3. Is visibility published, not admin-blocked or duplicate-suppressed, with no open blocking issue? If no, use reviewed administrator action.
4. Is effective URL/title/description usable? If no, correct source or typed override.
5. Do the customer's filters/geography exclude it? If yes, explain/adjust filters rather than widening eligibility.
6. Is a process-local cache still within its bounded TTL? Retry after expiry and check which process served it.

## Decision tree: queue not progressing

Check database connectivity → own worker heartbeat → global pause → eligible connected company boards → due company schedule → durable intent/message binding → active/expired fenced lease → attempt/retry/anomaly state. Escalate the first failed boundary, preserve evidence and never settle an old lease manually without understanding the guards.
`;

docs[26] = `# Developer handbook

## First thirty minutes

Read [00](00-START-HERE.md), [03](03-SYSTEM-ARCHITECTURE.md), [23](23-PROJECT-STATUS.md) and the relevant feature map. Confirm the actual runtime and unresolved release gates. Locate the exact UI/service/validator/database/test before changing code.

## First two hours

1. Use a supported Node version and run npm ci from the repository root.
2. Run npm run dev. The default application is 5173 with persistent private PostgreSQL 55433 and local mailbox 8025. It creates its own local secrets outside the repository.
3. Register a dedicated development account and verify it through the local mailbox. Do not use a real customer's identity as a fixture.
4. Inspect the account with npm run admin:role -- --local --email you@example.test. Assignment requires the exact reported UUID and matching email: npm run admin:role -- --local --user-id YOUR_UUID --role admin --confirm-email you@example.test. YOUR_UUID is a placeholder, never a public default account.
5. Open /admin/login and /explore. Confirm server authorization, not only the visible sidebar.
6. Start the independent development worker with npm run sync:local; inspect npm run sync:local:health. A normal worker includes scheduling; standalone hosted sync:scheduler is optional and must use its private dedicated database login.
7. Run npm run lint and relevant tests. If another QA run uses the default test ports, use node scripts/step16-regression.mjs or the actual test port overrides.

For an operator-owned isolated database, privately set DATABASE_URL and run npm run db:migrate; do not point reset/destructive tests at production. No .env file content belongs in the knowledge base.

## First working day

In an isolated development/QA dataset: create a verified real company, inspect its official career page/provider ownership, configure/test a connected board, fetch a bounded dataset, normalize and inspect warnings, import it, inspect source/effective rows, review publication eligibility and publish only an authorized QA record. Browse as a guest/customer, save it, apply only by opening the employer destination without submitting, trigger company Sync Now and inspect history/monitoring. Keep real-provider verification separate from synthetic failure fixtures.

## Change safely

- Feature or route: edit the existing App/AdminApp/CustomerApp tree and relevant page; preserve role gates and canonical URL behavior.
- API: add explicit dispatch/service validation; use the authorized actor and typed errors; keep safe response projection and add request tests.
- Migration: add a uniquely ordered migration and register it in scripts/migrate.mjs; test clean/replay/upgrade and foreign keys/guards. Never edit only a generated schema snapshot.
- ATS provider: extend shared provider registry plus adapter, mapping/capabilities/host allowlist, bounded extraction and fixtures; verify real board ownership before live import.
- Normalization: change a versioned rule/engine contract, test discrimination/unknown handling, then explicitly reprocess while preserving overrides.
- Matching: update shared validation/configuration and deterministic algorithm together; test hard geography exclusions and stable ranking.
- UI: compose shared primitives/theme tokens; run UI/token audits and meaningful responsive/keyboard checks.
- Worker: preserve durable intents, fencing, provider limits and idempotency; test expiry/retry/recovery before increasing concurrency.
- Release: follow [21](21-DEPLOYMENT-INFRASTRUCTURE.md). Packaging is not a deployed production service; current incomplete backup/container gates must be finished before release approval.

## Documentation impact checklist

Update route map for route changes; API catalog/examples for handler changes; source map/manifest for new modules; schema/ER for migrations; external integration/data flow for adapters; normalization/matching docs for algorithm changes; environment docs for configuration; security matrix for auth changes; worker/runbooks for operational changes; PRD/status/changelog and affected diagrams for every material feature/bug fix.

Run the knowledge validation tool and inspect rendered diagrams after edits. Historical snapshots are not the place to silently rewrite current behavior.
`;
docs[27] = `# Permanent AI agent instructions

1. Read 00-START-HERE.md, this file, relevant technical chapters and current project status.
2. Inspect actual implementation before assuming a requirement is already satisfied. Source and verified runtime behavior determine details.
3. Trace the affected UI, route, API, validation, authorization, service, transaction, table and tests using the feature/source map.
4. Preserve existing working modules, stable identities, discovery timestamps, customer saved references, typed overrides and queue fencing.
5. Reuse shared services, database and UI primitives. Implement only authorized scope; do not replace the stack to fit an illustrative diagram.
6. Run meaningful affected checks, record exact observed results and update knowledge, manifest/status/changelog and diagrams in the same change.
7. Report failing/blocked/unexecuted checks honestly. Historical green results do not supersede a new failure; source presence is not deployed infrastructure.

Never introduce duplicate authentication/databases/business logic, unnecessary AI/external dependencies, secret-bearing artifacts or weakened authorization. Never publish hidden/suppressed/restricted jobs or treat remote as worldwide without evidence. Destructive migrations, production rollback/data operations, purchases, DNS, hosted release and public launch require explicit authorization.

When documentation and code disagree, investigate and report the discrepancy. Do not silently change functionality during a documentation task, and do not silently edit requirements to make a defect disappear. Use the knowledge status vocabulary: implemented and verified, implemented but unverified, partially implemented, not implemented, deprecated, unknown.

Keep substantive knowledge inside PROJECT_KNOWLEDGE. Root README/AGENTS/CLAUDE and legacy paths are navigation entry points; operational code/config/migrations remain in their original required locations. Never copy real environment files, credentials, cookies, private customer rows or raw production responses into this folder.

Concurrent chats may share this checkout. Do not overwrite unrelated edits or terminate another run's services. Use isolated databases/ports and check source hashes when generating documentation from a changing tree.
`;
docs[28] = `# Evidence-based changelog

## 9 December 2026 — Local PostgreSQL independence

Moved all 22 active SQL migrations into database/migrations without changing their SQL bytes or recorded version IDs; preserved the unused old identity-provider migration in database/legacy. Updated migration readers and upgrade tests. Removed the two unused provider variables from each private local/build environment file and removed the obsolete provider CLI layout. The same persistent local cluster, Better Auth identities/password hashes, keys, job records and application API are retained. See [the independence report](POSTGRESQL-INDEPENDENCE.md) for backup, replay, build/lint and browser regression evidence.

Corrected the old company-registry test's outdated anonymous 404 expectation to the existing public company profile contract, with explicit assertions that internal notes, creator, version and board configuration remain private. Application endpoint behavior was preserved. The earlier shared-tab wrapping change remains in place and is included in UI verification.

Dates below come from migration filenames and existing reports; they are not invented Git commit dates. Git HEAD/author history is unavailable in the inspected checkout.

| Evidence period | Established work | References |
| --- | --- | --- |
| 29–30 November 2026 migration series | Better Auth/admin security, companies/boards, extraction activity, normalization, storage and job management | Actual ordered SQL files and historical reports |
| 1–2 December migration series | Lever/Ashby extraction, synchronization/worker controls, administrative completion/audit | scripts/migrate.mjs and archived phase 10–12 reports |
| 2–3 December historical live QA | Cloudflare/Spotify/Notion/Prima public source/API reconciliation | Historical verification and sanitized evidence register |
| 4 December migrations | Company daily schedules and company-only/default schedule corrections | company schedule migrations and synchronization tests |
| 5 December migrations | Job intelligence, customer foundation/search and search performance | Actual migration/source records, customer/phase 13–14 QA |
| 6 December customer completion migration | Saved jobs, reports, application click/SEO completion | Customer completion implementation and tests |
| 5–6 December design-system work | Central theme/typography/geometry, shared controls, registry/detail hierarchy and enforcement | Preserved design-system QA; later source inspection |
| 6 December unfinished Step 16 | Parameterized independent QA ports; partial Node production adapter and smoke tooling; fresh regression failures recorded | Step 16 initial audit, command records and known issues |
| 6 December knowledge handover | Centralized source/schema/API/route/feature references, historical consolidation, editable diagrams, isolated screenshots and validation | This folder and documentation validation results |

For future changes, append concrete behavior, source/migration/API impact, compatibility and executed test evidence. Attribute a commit only when a real commit exists. Keep prior reports intact but mark their milestone scope rather than presenting them as today's release status.
`;

for (const [number, content] of Object.entries(docs)) await put(filenames[Number(number)], content.trim() + "\n");
// Machine-readable route details include safe source references; no private records.
await put("DATABASE-REFERENCE/routes.json", JSON.stringify(routes.map((r) => ({ ...r, access: routeAccess(r.path), state_contract: "Shared loading, empty, error and not-found components; see page source for action-specific state" })), null, 2));
let screens = JSON.parse(await readFile(`${base}/SCREENSHOTS/index.json`, "utf8"));
await put("SCREENSHOTS/00-INDEX.md", "# Actual isolated application screenshots\n\nAll captures used an isolated migrated database and synthetic documentation accounts. They demonstrate rendering and layout, not production traffic, real customer data or complete workflow acceptance.\n\n| Screen | Route | Viewport | Role | Date | Source |\n| --- | --- | --- | --- | --- | --- |\n" + screens.map((s) => `| [${s.file}](${s.file}) | ${s.route} | ${s.viewport.width} × ${s.viewport.height} | ${s.user} | ${s.captured_at} | ${src(s.source).replace("](../", "](../../")} |`).join("\n") + "\n");
await put("DATABASE-REFERENCE/chapter-index.json", JSON.stringify(filenames, null, 2));
console.log(JSON.stringify({ narrative_chapters_written: Object.keys(docs).length, routes: routes.length, features: features.length, first_party_api_operations: endpoints.length }));
