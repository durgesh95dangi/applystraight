# Historical document: docs/STEP_16_INITIAL_AUDIT.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](STEP_16_INITIAL_AUDIT.md.original.txt).

---

# Step 16 initial repository audit

Audit started 6 December 2026. This records inspected implementation before Step 16 infrastructure changes. Source presence is not a fresh functional test or a production deployment claim.

## Actual system

| Area | Inspected implementation | Initial verification status |
| --- | --- | --- |
| Web client | React 19, React Router 7, Vite 8, TypeScript; administrator and customer interfaces share one repository | Implemented; fresh regression pending |
| UI | Tailwind 4, locally owned shadcn components, `src/theme.css`; administrator and application-wide audits are wired into lint | Implemented; fresh lint/browser checks pending |
| API | `server/auth.ts` composes authentication and domain services; `server/worker.ts` is the production Cloudflare adapter | Implemented; packaging/runtime recheck pending |
| Persistence | PostgreSQL and parameterized `pg` repositories; Better Auth uses Kysely's PostgreSQL dialect | Implemented; integrity, restore and scale checks pending |
| Authentication | Better Auth, verified administrator authorization, live session/role checks and separate customer authorization | Implemented; fresh security checks pending |
| Queue and workers | pg-boss, independent Node synchronization/classification/import processing, scheduler and heartbeat checks | Implemented; fresh recovery/capacity checks pending |
| Sources | Greenhouse, Lever Global/EU, Ashby and manual jobs through shared normalization/storage | Implemented; current live ownership/API verification pending |
| Customer functionality | Onboarding, preferences, search/matching, details, bookmarks, company directory, SEO and reporting | Implemented; fresh end-to-end checks pending |
| Migrations | Explicit ordered runner in `scripts/migrate.mjs`; 22 application migrations through customer completion | Present; clean/replay/upgrade checks pending |
| Existing QA | Browser suites and service verifiers; historical live-provider, load and security evidence | Historical evidence only; not relabelled as a Step 16 pass |

The supplied diagram and brief call the applications Next.js. There is no Next.js dependency, app-router server or Next.js server-action implementation. Step 16 will preserve the actual React/Vite/shared API architecture. PostgreSQL is shared by both interfaces; the persistent Node worker is not a Cloudflare Worker.

## Verified preparation gaps

- No Docker CLI in PATH or the usual Docker Desktop executable location. Container build/start verification is blocked on Docker access unless an existing supported runtime becomes available. It must not be reported as passed from file inspection.
- No Dockerfile, Compose stack or GitHub Actions workflow was found in the initial repository scan.
- No production Node HTTP adapter was found. The existing Node adapter is a Vite development server; it must not be described as a production server.
- No implemented backup/restore operator tooling or verified external backup delivery was found in the initial scan. Existing operational monitoring does not establish backup success.
- No hosted release, domain configuration, provider purchase, delivered external alert or completed beta was verified.
- There is no existing Git HEAD or configured remote in this checkout. Local source/build verification cannot establish a working remote release/rollback pipeline.
- Earlier architecture documents retain historical Next.js proposals and customer-placeholder descriptions. Current documentation must replace or clearly separate those historical plans from the implemented system.
- Default browser QA ports are shared with other work. Step 16 needs independent databases, accounts, ports and evidence, without resetting the persistent development database or interrupting other QA runs.

## Execution approach

1. Run fresh isolated regression, service, browser, database and security checks. Preserve exact commands, results, timestamps and fixture/live-data distinctions.
2. Verify current official career pages and public ATS responses before importing a bounded real dataset through the actual UI. Exercise shared administrator/customer lifecycle transitions with database evidence.
3. Prepare production-compatible infrastructure around the shared API without a framework rewrite. Add only the adapter/operator tooling needed for a real executable deployment path.
4. Measure controlled synthetic workloads and storage, inspect query plans and fix reproduced defects. Use bounded load and report unexecuted larger scenarios explicitly.
5. Implement and locally exercise migration, health, backup/restore, monitoring and rollback tooling where the available runtime permits it.
6. Write the required documentation from the resulting files, observed behavior and evidence. Label prepared configuration, executed local checks, proposed targets and unverified hosted infrastructure separately.

Production deployment, purchases, live DNS changes, destructive production actions and public launch remain subject to the explicit approval required by the Step 16 request. Preparation and local verification do not imply that approval or a launched service.
