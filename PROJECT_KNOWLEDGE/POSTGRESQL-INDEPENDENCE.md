# Supabase independence and local PostgreSQL preservation

Date: 9 December 2026

## Outcome

The running DirectApply application uses Better Auth, the Node `pg` client, an embedded persistent PostgreSQL cluster and `pg-boss`. Source inspection found no Supabase runtime SDK dependency. The work removes unused Supabase environment settings and the Supabase-named migration directory while retaining the current database, user credentials, application behavior and ordered migration identities.

## Changes

- Relocated 22 active SQL migration files from `supabase/migrations` to `database/migrations`; preserved their file contents and SHA-256 hashes. The independence check reports 23 relocated SQL files because it also verifies the archived historical SQL file.
- Moved the unused provider-specific profile migration to `database/legacy`; it is not part of the active migration runner.
- Updated the migration runner, test readers and project-reference generators to read from `database/migrations`.
- Removed unused Supabase URL and publishable-key entries from local environment files. Their original contents were backed up outside the repository before editing.
- Added `npm run db:check` to check runtime source/configuration for provider dependencies and confirm migration file integrity.
- Corrected the company detail browser assertion to reflect the existing public company profile behavior and explicitly verify that internal fields remain private. No application endpoint behavior was changed.

## Existing local data and authentication

The persistent PostgreSQL data directory and generated local login keys remain at their original user-local path. No database was reset, reinitialized, or restored. Before editing, a custom-format `pg_dump` archive was written outside the repository and validated with `pg_restore --list`; its size was approximately 800 MB. A pre-change row-count inventory was saved with the private QA artifacts.

After the edits, the idempotent migration function ran against the existing local cluster using its generated local key. The migration history remained at 21 rows. Representative counts matched the captured inventory:

| Table | Before | After |
| --- | ---: | ---: |
| `public.companies` | 6,637 | 6,637 |
| `public.jobs` | 117,085 | 117,085 |
| `public.customer_profiles` | 3 | 3 |
| `directapply_auth.user` | 3 | 3 |

## Verification

- `npm run db:check` — passed: 284 source files, 3 environment files, 23 SQL integrity checks and zero runtime provider dependencies.
- `npm run build` — passed.
- `npm run lint` — passed.
- `npm run db:migrate -- --local` — passed against the existing cluster; local mode reads the private generated key directly and does not create a `.env` file.
- Local application HTTP checks — `/api/auth/ok`, `/explore` and `/admin/login` returned HTTP 200.
- Full Playwright suite — 264 passed, 1 failed, 9 skipped. The remaining failure is the mobile guest-discovery search URL assertion; it is tracked in [known issues](QA-REPORTS/KNOWN-ISSUES.md) and is separate from the migration changes.

The package script `npm run db:migrate` without `--local` expects `DATABASE_URL` from a private `.env`; this workspace intentionally has no `.env`.

## Standalone completion audit — 9 December 2026

The follow-up request extended verification to all backend functions, migrations, workers and serving the frontend/backend on one server. The audit found that business services already used direct `pg` queries, Better Auth already stored identities in `directapply_auth`, and scheduling/queues already used PostgreSQL/pg-boss. Active SQL requires only PostgreSQL and `pg_trgm`; optional legacy-identity guards and privilege revocations are compatibility safeguards, not a hosted service dependency. Migration contents/IDs were preserved.

Added `npm start` and `npm run health` for the existing standalone Node adapter, `npm run db:provision` for separate restricted web/worker logins, unified `postgresUrlConfiguration` (`_FILE` secret support + PostgreSQL URL validation) across `scripts/migrate.mjs`, `scripts/provision-runtime-logins.mjs`, `scripts/sync-worker.mjs`, `scripts/sync-health.mjs`, `scripts/seed-intelligence.mjs`, and `scripts/admin-role.mjs`, static asset security header parity in `server/web-runtime.mjs`, and `npm run test:runtime`. Provisioning is transactional, rejects elevated existing logins and short passwords, and preserves existing passwords on replay. Fixed `QA-003` mobile guest search race in `src/customer/ExplorePage.tsx`, `saved_jobs` least-privilege `ON CONFLICT DO NOTHING` handling in `server/customer/saved-jobs.ts`, and `pg-boss` test supervision timing in `scripts/verify-sync-edges.mjs`.

Observed standalone checks:

- `npm run db:check`: passed; 285 source files, 22 active SQL files, 23 relocated SQL hashes, zero direct/transitive provider SDK or runtime service dependencies.
- `npm run test:runtime`: build passed and 17 checks passed, using disposable PostgreSQL, real restricted web/worker logins, built assets, Step 15 SEO/sitemap/saved-jobs/reports, `_FILE` secret paths, worker/scheduler/health CLI, and `npm start`.
- `npm run test:sync`: 34 controlled checks passed, including real non-owner worker login, scheduling, multi-worker fencing, retries, crash recovery, ingestion, job identity/discovery preservation and conservative closure.
- `npm run test:worker`: passed Cloudflare Workers/Miniflare verification including Step 15 customer discovery/saved/companies/reporting/SEO/sitemaps.
- Playwright customer + project suite (`tests/customer.spec.ts`, `tests/customer-discovery.spec.ts`, `tests/customer-completion.spec.ts`, `tests/project.spec.ts`): 20 passed across desktop/mobile (`0` failures), resolving `QA-003`.
- Non-customer Playwright regression suite (20 specs): 249 passed, 9 expected desktop-only skips, `0` failures.
- `npm run lint`: passed (`0` violations). See [Phase 15 QA](QA-REPORTS/QA_REPORT_PHASE_15.md) and [known issues](QA-REPORTS/KNOWN-ISSUES.md).

## Scope and remaining boundary

The local installation and standalone Node hosting path are independent of Supabase. Frontend, API, PostgreSQL and worker can run on one host; see the [complete setup procedure](STANDALONE-POSTGRESQL.md). No remote Supabase account or service was accessed, no remote data was imported, and the persistent development cluster was not reset or reinitialized. The archived SQL is historical material and is not executed. Any remote-only data, Storage objects or functions still require a separately authorized inventory/export before deleting a remote project. Public deployment, DNS/TLS, real email delivery and off-host recovery remain unverified.

See also [database schema](07-DATABASE-SCHEMA.md), [environment configuration](20-ENVIRONMENT-CONFIGURATION.md), [deployment infrastructure](21-DEPLOYMENT-INFRASTRUCTURE.md), [project status](23-PROJECT-STATUS.md), and [changelog](28-CHANGELOG.md).
