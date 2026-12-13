# Historical document: README.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](README.md.original.txt).

---

# DirectApply

Step 13 adds **Job Intelligence** to the existing admin application: editable roles/skills/aliases/rules, deterministic classification, protected corrections, CSV transfer, background backfill, tester and coverage/queue monitoring. See [requirements audit](../docs/STEP_13_REQUIREMENTS_AUDIT.md), [implementation and startup/deployment](../docs/STEP_13_IMPLEMENTATION.md) and [current QA status](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_13.md). Restart local API/worker processes after applying the new migration.

The [DirectApply design system](../docs/DESIGN_SYSTEM.md) defines the shared Tailwind/shadcn components, theme tokens and desktop admin controls. Run `npm run ui:check` to enforce component and color consistency across admin modules.

Desktop administrator redesign is implemented: shared filter drawers, contextual company actions, scheduling presets and a compact dashboard with environment/scheduling status. Verified with 51 affected desktop checks, six final retests, build/Worker checks and screenshots at 1280/1440/1920px. [Usage](ADMIN_USER_GUIDE.md#desktop-list-controls) · [Verification](../../../qa/evidence/desktop-redesign/verification.json).

Independent final Steps 1–12 QA completed 3 December 2026: **GO for customer development**. Passed 208 full regressions plus four live acceptance specs (212/212), 64 controlled groups and 800 real-job source/database/UI comparisons. Six defects were fixed and retested. See [final QA](../../QA-REPORTS/HISTORICAL/docs/FINAL_ADMIN_QA_REPORT.md), [executed cases](../../QA-REPORTS/HISTORICAL/docs/QA_TEST_CASES_STEPS_1_12.md) and [administrator guide](ADMIN_USER_GUIDE.md). Hosted deployment remains separate; Step 13 had not started at that historical checkpoint.

Step 11 adds independent PostgreSQL-backed background synchronization for Greenhouse, Lever global/EU and Ashby, conservative closure/reopening, company daily schedules, queue controls and worker monitoring. See [background workers](BACKGROUND_WORKERS.md), [synchronization architecture](SYNCHRONIZATION_ARCHITECTURE.md), [queue settings](QUEUE_CONFIGURATION.md), [lifecycle rules](JOB_LIFECYCLE_RULES.md) and [Phase 11 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_11.md). Hosted deployment remains release work.

DirectApply uses React, TypeScript, shadcn/ui and Tailwind. The browser talks to the same-origin Better Auth API at `/api/auth`. PostgreSQL stores users, password hashes, sessions and profiles. The Cloudflare Worker sends verification and recovery emails directly through Resend's HTTPS API.

Authentication/admin security, company/ATS configuration, deterministic normalization, permanent ingestion and administrator job management are implemented. Manual jobs, persistent corrections/conflict review, publishing/hiding, reversible duplicate suppression, quality review, bulk actions and activity history share the existing source storage and authorization system. Automated synchronization reuses these services. Step 12 staged bulk-company imports, background connection verification, monitoring/alerts, users, immutable audit, settings, exports and maintenance are implemented. MFA and customer features remain future work. Hosted migration/deployment and resource checks remain release work.

See [Architecture](ARCHITECTURE.md), [Administrator operations](../docs/ADMIN_SECURITY.md), [Company Management](../docs/COMPANY_MANAGEMENT.md), [ATS Configuration](../docs/ATS_CONFIGURATION.md), [Greenhouse extraction](../docs/GREENHOUSE_EXTRACTION.md), [Normalization](../docs/NORMALIZATION_RULES.md), [database schema](DATABASE_SCHEMA.md), [job ingestion](JOB_INGESTION.md), [job management](JOB_MANAGEMENT.md), [override rules](JOB_OVERRIDE_RULES.md), [publication rules](JOB_PUBLICATION_RULES.md), [deduplication](DEDUPLICATION_RULES.md), [Step 9 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_9.md) and [Task tracker](TASKS.md).

The [admin application foundation](../docs/ADMIN_FOUNDATION.md) adds grouped navigation, a collapsible sidebar, mobile drawer, account menu and dashboard with unavailable metrics. All ten core administrative workspaces are functional and protected. The completed foundation now includes operational dashboard data and the Step 12 administration modules. See the [Steps 1–3 QA report](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_1_3.md) for verification and remaining release checks.

## Run locally

Use Node.js 22.18 or newer and npm. From the repository root:

```sh
npm ci
npm run dev
```

Open [the app](http://127.0.0.1:5173/auth/sign-up). Create an account, open [the local inbox](http://127.0.0.1:8025/) and click the verification link, then sign in. The same inbox receives password recovery messages. Reload the inbox after requesting an email.

The dev command starts Vite, Better Auth, a loopback PostgreSQL instance on port 55433 and the mail catcher. No provider credentials or Docker installation are needed. Development registrations persist across restarts in the local database. On Windows, the data and generated local secrets are under `%LOCALAPPDATA%\DirectApply` in a workspace-specific directory. The inbox is held in memory and clears on restart. Use Ctrl+C to stop the services.

## Verify

```sh
npx playwright install chromium
npm test
npm run test:worker
npm run typecheck
npm run lint
npm run deploy:check
```

The offline normalization benchmark is `node --expose-gc scripts/benchmark-normalization.mjs`; the isolated database ingestion benchmark is `node --expose-gc scripts/verify-ingestion.mjs`. Migrations, including permanent job tables, are installed through the existing runner (also used by `npm run dev`); restart the dev process after updating server code. See the Step 8 QA report for measured storage performance, bounded interactive imports, current audit findings and the passing local Worker recheck. No hosted migration or deployment is performed by these benchmarks.

Playwright runs the complete UI flow against Better Auth, PostgreSQL and email links captured by an isolated local inbox. Tests use ports 5174, 55434 and 8026. The normal development app can keep running on 5173. The deploy check type-checks, builds the SPA and bundles the Worker with Wrangler in dry-run mode.

| Hour 1 check                                                                            | Result                                                                                         |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Signup, verification, resend, sign-in, logout                                           | Passed with local PostgreSQL and captured email links                                          |
| Forgotten password, single-use reset, signed-in password change, old-session revocation | Passed locally                                                                                 |
| Profile creation, protection and persistence                                            | Passed locally. Hosted profile trigger and restricted browser roles also verified              |
| Two independently signed-in users                                                       | Passed on desktop and mobile. Each user could access only their own profile                    |
| Cloudflare Worker                                                                       | Bundle and local Workers-runtime authentication checks passed with a simulated Resend response |
| Real Resend delivery, deployed callbacks, public Worker URL                             | Pending hosted configuration and deployment                                                    |

## Accounts and profiles

Better Auth stores registrations in `directapply_auth."user"`, credentials in `directapply_auth.account` and login sessions in `directapply_auth.session`. Its auth schema is private. Each successful user insert creates a `public.profiles` row in the same transaction. The account page calls `GET /api/profile`. The server validates the session cookie and selects the signed-in user's profile by ID.

The hosted Supabase project `mtijlxyilvllsqjouean` has the Better Auth migration applied. The previous auth and profile tables contained zero users at cutover. The migration detached the old profile trigger and foreign key, removed browser-role access, and connected the existing profile table to Better Auth. Supabase's managed Auth service is separate from the app. See **Table Editor → public → profiles** for hosted profile rows. To check hosted registration without displaying personal data, use the SQL Editor:

```sql
select count(*) as registered_users from directapply_auth."user";
select count(*) as profiles from public.profiles;
```

The local development app uses its own database. Entries from `npm run dev` appear locally. Hosted entries appear when the Worker runs with the hosted connection string.

## Configure the hosted Worker

The Better Auth and additive admin-security migrations are installed on this project's database. For a fresh or existing Better Auth PostgreSQL database, provide an operator's `DATABASE_URL` privately in the process environment and run `npm run db:migrate`. The ordered runner records missing migrations transactionally and can be run again. A database containing legacy Supabase Auth users or profiles requires an identity migration before the original cutover will run.

For the Worker, create a dedicated database login. From an administrator's `psql` session, run once:

```sql
create role directapply_worker login;
grant directapply_server to directapply_worker;
\password directapply_worker
```

The last command prompts privately. In the Supabase **Connect** dialog choose the session pooler connection string, change the login from `postgres.PROJECT_REF` to `directapply_worker.PROJECT_REF`, and use that login's URL-encoded password. Use TLS with `sslmode=verify-full`. The migration grants the server role the table privileges it needs.

For hosted mail, verify a sending domain in Resend and create a sending API key for that domain. Set the following Worker bindings under **Cloudflare → Workers & Pages → directapply → Settings → Variables and Secrets** or use Wrangler's private prompts. The placeholder names are in [.env.example](../../../.env.example).

| Binding              | Value                                                                                                             |
| -------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`       | TLS PostgreSQL connection string for the dedicated login                                                          |
| `BETTER_AUTH_SECRET` | High-entropy secret of at least 32 characters, generated in a password manager and kept stable across deployments |
| `BETTER_AUTH_URL`    | The canonical HTTPS origin, initially `https://directapply.YOUR-SUBDOMAIN.workers.dev`                            |
| `RESEND_API_KEY`     | Resend sending key                                                                                                |
| `EMAIL_FROM`         | Sender address on the verified Resend domain                                                                      |

## Deploy to Cloudflare Workers Free

Use the account's Workers Free plan. Confirm the available workers.dev subdomain in Workers & Pages. From the repository root:

```sh
npx wrangler login
npx wrangler secret put DATABASE_URL
npx wrangler secret put BETTER_AUTH_SECRET
npx wrangler secret put BETTER_AUTH_URL
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put EMAIL_FROM
npm run deploy
```

For an initial atomic upload, Wrangler also accepts `npm run deploy -- --secrets-file PATH_TO_PRIVATE_JSON` with the five bindings in a private JSON file outside the repository. Subsequent code-only deployments use `npm run deploy`. Wrangler checks that the required secret names are configured.

Verify the workers.dev URL printed by Wrangler. Register using a mailbox you control, open the verification email, sign in, then request a reset and sign in with the new password. Confirm the corresponding profile in the hosted database. Before adding a custom domain, verify these flows on workers.dev. If the canonical domain changes, update `BETTER_AUTH_URL`, then test both links again.

[Better Auth email and password](https://better-auth.com/docs/authentication/email-password) · [Better Auth PostgreSQL adapter](https://better-auth.com/docs/adapters/postgresql) · [Cloudflare Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/) · [Resend email API](https://resend.com/docs/api-reference/emails/send-email)
