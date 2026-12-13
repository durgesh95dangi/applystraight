# Single-server PostgreSQL operation

Date: 9 December 2026. DirectApply can serve its built React frontend and all HTTP APIs from one Node process on one machine, with core PostgreSQL and one background worker on that same machine. Supabase and a separate frontend hosting service are not required. The Cloudflare adapter remains optional. This is a tested local hosting path, not a claim that a public server has been deployed.

## What runs where

| Component | Standalone implementation |
| --- | --- |
| Frontend and backend | `npm start`: `scripts/start-web.mjs` → `server/web-runtime.mjs` → built `dist` assets and shared `createApi` |
| Identity, sessions, verification/reset state | Better Auth in Node, private `directapply_auth` PostgreSQL schema |
| Business data, triggers, policies and SQL functions | Core PostgreSQL; 22 ordered files under `database/migrations`, registered by `scripts/migrate.mjs` |
| Search and matching | PostgreSQL queries and the existing Node domain services |
| Schedules, ingestion, imports and classification | `npm run sync:worker`; PostgreSQL/pg-boss queues, durable intents and fenced processing |
| Email | Local mailbox during development; configured Resend transport for the standalone web runtime |
| HTTPS | A reverse proxy on the same machine forwards to Node on loopback |

The normal background worker includes scheduling. `sync:scheduler` is available if deliberately separated; a second server is not required. PostgreSQL needs its bundled/contrib `pg_trgm` extension. Active SQL has no hosted auth helper, storage, realtime, vault, network or cron service requirement. Optional checks/revocations for legacy `auth.users`, `anon` and `authenticated` are cutover safeguards; they do not require those objects to exist. Existing nonempty legacy identities deliberately block a fresh identity migration instead of being discarded.

## Keep the existing local installation

Continue using `npm run dev` and `npm run sync:local`. Development keeps its generated secrets, existing PostgreSQL data and mailbox outside the checkout. No reset or database recreation is needed. `npm run db:migrate -- --local` checks/applies registered migrations to that running cluster. The standalone audit uses disposable databases and does not provision new credentials in the persistent development cluster.

## Set up an operator-owned PostgreSQL database

Use Node compatible with `package.json` (22.18.0 or newer), PostgreSQL with `pg_trgm`, and a private database. PostgreSQL may listen only on loopback when all services share a machine. A remote PostgreSQL URL also works; configure certificate-verified TLS across untrusted networks.

1. Install the application with `npm ci`, then `npm run build`. Keep the backend source, `src/shared`, `scripts`, `database` and installed runtime dependencies alongside `dist`; copying only `dist` does not include the backend. TypeScript source is executed with Node's type stripping.
2. In a private `.env.migrate`, set `DATABASE_URL` to the database owner/operator connection and set two distinct random passwords of at least 32 characters: `DIRECTAPPLY_WEB_PASSWORD` and `DIRECTAPPLY_WORKER_PASSWORD`. These are operator secrets, not browser variables. Use a fresh empty database for a new installation; importing an existing installation requires its own authorized backup/restore, preserving all application schemas and migration history.
3. Run the following from the checkout. The owner needs permission to create roles and install the extension. Provisioning runs in a transaction, refuses elevated existing runtime roles, and preserves existing passwords on replay.

```sh
node --env-file=.env.migrate scripts/migrate.mjs
node --env-file=.env.migrate scripts/provision-runtime-logins.mjs
```

The resulting login `directapply_web` is granted `directapply_server`; `directapply_sync` is granted `directapply_worker`. Both logins are non-owner, non-superuser and `NOINHERIT`; the application selects its intended group with PostgreSQL connection options. The groups are created by the migrations. Password changes require an explicit operator rotation; rerunning provisioning with different supplied values does not rotate existing credentials. Do not use the owner connection to run the web application or worker.

4. Create the application's private `.env` using the root `.env.example`. Set `DATABASE_URL` to the **web login** URL and `SYNC_DATABASE_URL` to the **worker login** URL for the same database. URL-encode passwords when constructing connection URLs. Set a stable random `BETTER_AUTH_SECRET`, the canonical `BETTER_AUTH_URL`, `RESEND_API_KEY`, and verified `EMAIL_FROM`. Keep the owner environment out of the runtime process. All standalone web, migration, provisioning, seeding, admin-role, worker, scheduler, and health scripts also support `NAME_FILE` (such as `DATABASE_URL_FILE` and `SYNC_DATABASE_URL_FILE`) via `postgresUrlConfiguration` in `server/runtime-config.mjs`.
5. Run the following as separate long-running processes on the same machine:

```sh
npm start
npm run sync:worker
```

`npm start` loads `.env`, serves the frontend and API on `HOST`/`PORT` (default `127.0.0.1:3000`), and handles shutdown signals. Run `npm run health` for web readiness and `npm run sync:health` for worker heartbeat/scheduler health. `NODE_ENV=production` is the template default. Production requires an HTTPS canonical origin; loopback HTTP is available only in test mode, while `npm run dev` remains the normal local development entry point.

6. On a Linux server, supervise these two processes using the host's process manager (for example, systemd), with the checkout as their working directory, a non-root OS account, restart-on-failure and a shutdown grace of at least 30 seconds. Keep PostgreSQL data on persistent storage. Configure a local TLS reverse proxy to forward the application's hostname to `127.0.0.1:3000`. Serve the same origin for `/api`, `/admin`, customer pages and assets. If enabling `TRUST_PROXY_HOST`, use a private proxy hostname and configure it to overwrite `X-Forwarded-For` with a single client address; otherwise rate limits use the connecting peer address. Do not expose the loopback backend port directly.

No container engine is required. Docker/Compose images, host provisioning, DNS/TLS deployment, production mail delivery, off-host backups and a restore drill have not been executed by this change. These remain deployment work, not a Supabase application dependency.

## Verification and cutover boundaries

Run `npm run db:check`, `npm run test:runtime`, `npm run test:sync`, `npm run lint` and the affected browser suite. See [migration audit](POSTGRESQL-INDEPENDENCE.md), [company access contract](QA-REPORTS/COMPANY-DETAIL-CONTRACT.md) and [known issues](QA-REPORTS/KNOWN-ISSUES.md) for results. The runtime check creates a disposable PostgreSQL database, replays migrations, uses real restricted web/worker logins, exercises authentication and public/admin APIs, serves built assets, and starts both worker modes without Supabase credentials.

The application in this checkout has no Supabase runtime dependency. No remote Supabase account, its data, Storage files or hosted functions were accessed during this work. This repository audit cannot establish whether additional remote-only data or services exist. Before deleting a remote project, retain an authorized export and verify any remote-only state separately. Current local Better Auth identities and the persistent development database are preserved.
