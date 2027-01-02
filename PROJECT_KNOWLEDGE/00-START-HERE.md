# DirectApply developer and AI handover

DirectApply discovers employer vacancies through public ATS feeds, normalizes and stores them, lets administrators review publication, and lets customers find, match and bookmark jobs before applying on the employer's website. It does not submit applications.

**Current implementation:** React/Vite browser applications, one shared Better Auth/domain API, PostgreSQL and independent Node/pg-boss workers. There is no Next.js application, React Server Component tree or Next.js server-action layer. The supplied illustrative diagrams have been corrected.

**Release status:** local functionality exists; public launch is not approved or verified. Customer Step 15, company-detail contracts (`10` passed), standalone Node single-server core PostgreSQL verification (`17` checks), sync recovery (`34` checks), Customer + Project Playwright E2E (`20` passed, resolving `QA-003`), and the 20-spec non-customer regression suite (`249` passed, `9` expected skips, `0` failures) all pass locally. Core PostgreSQL independence and serving frontend/backend together are verified locally; see [Phase 15 QA](QA-REPORTS/QA_REPORT_PHASE_15.md), [migration report](POSTGRESQL-INDEPENDENCE.md), and [single-server setup](STANDALONE-POSTGRESQL.md). See [status](23-PROJECT-STATUS.md) and [validation](29-DOCUMENTATION-VALIDATION.md).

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
- npm start: built frontend and shared backend API on one Node server; see [setup](STANDALONE-POSTGRESQL.md) for private PostgreSQL credentials and worker configuration.
- npm run test:runtime: standalone web, auth, migration and dedicated worker-login verification on disposable PostgreSQL.
- npm test: isolated browser regression with synthetic failure fixtures.
- node scripts/step16-regression.mjs: same regression on its own configured ports; inspect current failures.
- npm run test:worker: build and emitted Cloudflare runtime verification.
- npm run sync:local and npm run sync:local:health: independent development worker and health.
- npm run db:migrate: trusted operator migration using private DATABASE_URL.
- npm run deploy:check: Cloudflare package dry run, not a deployment.

## Invariants

Keep stable job identity and first discovery dates; preserve active administrator overrides and saved references. Failed/partial snapshots cannot close missing jobs. Remote does not imply worldwide. Public feeds use explicit eligibility and safe projections. Imported content must be sanitized. Never copy keys, cookies, private profiles or raw production payloads into documentation. Production changes, purchases, DNS and public release require explicit authorization.

## Documentation index

- [00 START HERE](00-START-HERE.md)
- [01 PROJECT OVERVIEW](01-PROJECT-OVERVIEW.md)
- [02 PRODUCT REQUIREMENTS](02-PRODUCT-REQUIREMENTS.md)
- [03 SYSTEM ARCHITECTURE](03-SYSTEM-ARCHITECTURE.md)
- [04 CODEBASE MAP](04-CODEBASE-MAP.md)
- [05 INFORMATION ARCHITECTURE](05-INFORMATION-ARCHITECTURE.md)
- [06 USER FLOWS](06-USER-FLOWS.md)
- [07 DATABASE SCHEMA](07-DATABASE-SCHEMA.md)
- [08 INTERNAL API REFERENCE](08-INTERNAL-API-REFERENCE.md)
- [09 EXTERNAL API INTEGRATIONS](09-EXTERNAL-API-INTEGRATIONS.md)
- [10 COMPLETE DATA FLOW](10-COMPLETE-DATA-FLOW.md)
- [11 BUSINESS RULES](11-BUSINESS-RULES.md)
- [12 NORMALIZATION ENGINE](12-NORMALIZATION-ENGINE.md)
- [13 ADMIN APPLICATION](13-ADMIN-APPLICATION.md)
- [14 CUSTOMER APPLICATION](14-CUSTOMER-APPLICATION.md)
- [15 ADMIN CUSTOMER CONNECTION](15-ADMIN-CUSTOMER-CONNECTION.md)
- [16 AUTHENTICATION SECURITY](16-AUTHENTICATION-SECURITY.md)
- [17 WORKERS SYNCHRONIZATION](17-WORKERS-SYNCHRONIZATION.md)
- [18 SEARCH MATCHING](18-SEARCH-MATCHING.md)
- [19 DESIGN SYSTEM](19-DESIGN-SYSTEM.md)
- [20 ENVIRONMENT CONFIGURATION](20-ENVIRONMENT-CONFIGURATION.md)
- [21 DEPLOYMENT INFRASTRUCTURE](21-DEPLOYMENT-INFRASTRUCTURE.md)
- [22 TESTING QA](22-TESTING-QA.md)
- [23 PROJECT STATUS](23-PROJECT-STATUS.md)
- [24 TECHNICAL DECISIONS](24-TECHNICAL-DECISIONS.md)
- [25 TROUBLESHOOTING](25-TROUBLESHOOTING.md)
- [26 DEVELOPER HANDBOOK](26-DEVELOPER-HANDBOOK.md)
- [27 AI AGENT INSTRUCTIONS](27-AI-AGENT-INSTRUCTIONS.md)
- [28 CHANGELOG](28-CHANGELOG.md)
- [29 DOCUMENTATION VALIDATION](29-DOCUMENTATION-VALIDATION.md)
- [Premium payments (Dodo)](PAYMENTS-DODO.md)
- [Public pages for search engines and AI assistants](SEO-PUBLIC-PAGES.md)
- [New jobs in the administrator's Telegram](TELEGRAM-NEW-JOBS.md)
- [Product analytics (PostHog)](ANALYTICS-POSTHOG.md)
- [Google Analytics and Tag Manager (removed)](ANALYTICS-GOOGLE.md)
- [Extraction methods](EXTRACTION-METHODS.md): per-ATS recipe and 24-hour strategy
- [Job pipeline](JOB-PIPELINE.md): no deletion, new = unseen job ID, listing index, unmatched titles, adaptive schedules

- [Visual diagram index](DIAGRAMS/00-INDEX.md): 57 editable diagrams and rendered previews.
- [Source module reference](04-CODEBASE-MAP.md) and [schema reference](07-DATABASE-SCHEMA.md).
- [Machine-readable manifest](project-manifest.json).
- [Historical documentation register](HISTORY/00-INDEX.md): preserved context, not current completion claims.
- [QA evidence register](QA-REPORTS/00-INDEX.md).

Future agents must read [27-AI-AGENT-INSTRUCTIONS.md](27-AI-AGENT-INSTRUCTIONS.md), inspect current source and update affected knowledge in the same change.

**Local PostgreSQL independence (9 December 2026):** `npm run dev` runs DirectApply on its persistent local PostgreSQL cluster without a Supabase project, SDK, CLI or Supabase environment key. Active SQL migrations are under `database/migrations`; old identity-provider SQL is archived under `database/legacy`. Existing data and login keys are preserved. See [migration report](POSTGRESQL-INDEPENDENCE.md).
