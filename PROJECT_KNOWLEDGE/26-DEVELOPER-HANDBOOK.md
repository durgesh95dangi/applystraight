# Developer handbook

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

For a standalone installation, follow [single-server PostgreSQL operation](STANDALONE-POSTGRESQL.md): migrate with owner credentials, provision restricted runtime logins, build, then run `npm start` and `npm run sync:worker` on the same host. `npm run test:runtime` verifies this path with disposable PostgreSQL and built assets. Cloudflare and Supabase are not needed for it.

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
