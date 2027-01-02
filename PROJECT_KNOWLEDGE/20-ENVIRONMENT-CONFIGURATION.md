# Environment configuration

Only names and safe descriptions are recorded. Real values and local key files must remain private. Never expose DATABASE_URL, SYNC_DATABASE_URL, BETTER_AUTH_SECRET or RESEND_API_KEY through VITE variables.

The default development command creates a persistent private PostgreSQL cluster and local mailbox without reading hosted credentials. Migration/operator commands explicitly load .env via Node's --env-file-if-exists. Node production adapter configuration is partial/unverified; see project status. Sync concurrency, timeouts, retention and schedules are chiefly database configuration, not undocumented environment switches.

| Name | Scope / sensitivity | Consumers |
| --- | --- | --- |
| DIRECTAPPLY_TEST_DB_PASSWORD | Sensitive; private runtime/operator setting | [playwright.config.ts](../playwright.config.ts), [scripts/dev.mjs](../scripts/dev.mjs), [tests/admin-completion.spec.ts](../tests/admin-completion.spec.ts), [tests/admin-foundation.spec.ts](../tests/admin-foundation.spec.ts), [tests/admin.spec.ts](../tests/admin.spec.ts), [tests/ats.spec.ts](../tests/ats.spec.ts), [tests/companies.spec.ts](../tests/companies.spec.ts), [tests/customer-completion.spec.ts](../tests/customer-completion.spec.ts), [tests/customer-discovery.spec.ts](../tests/customer-discovery.spec.ts), [tests/customer.spec.ts](../tests/customer.spec.ts), [tests/desktop-admin.spec.ts](../tests/desktop-admin.spec.ts), [tests/ingestion.spec.ts](../tests/ingestion.spec.ts), [tests/intelligence.spec.ts](../tests/intelligence.spec.ts), [tests/job-management.spec.ts](../tests/job-management.spec.ts), [tests/normalization-integration.spec.ts](../tests/normalization-integration.spec.ts), [tests/providers.spec.ts](../tests/providers.spec.ts), [tests/qa-phase-4-6.spec.ts](../tests/qa-phase-4-6.spec.ts), [tests/qa-security.spec.ts](../tests/qa-security.spec.ts), [tests/synchronization.spec.ts](../tests/synchronization.spec.ts) |
| DIRECTAPPLY_FINAL_QA_RUN_ID | Development/QA/operator; never assume production | [playwright.final-admin.config.ts](../playwright.final-admin.config.ts) |
| LOCALAPPDATA | Runtime/build setting; inspect consumer defaults | [scripts/admin-role.mjs](../scripts/admin-role.mjs), [scripts/dev.mjs](../scripts/dev.mjs), [scripts/final-qa-development.mjs](../scripts/final-qa-development.mjs), [scripts/migrate.mjs](../scripts/migrate.mjs), [scripts/sync-local.mjs](../scripts/sync-local.mjs) |
| DIRECTAPPLY_FINAL_QA_ROOT | Development/QA/operator; never assume production | [scripts/dev.mjs](../scripts/dev.mjs), [scripts/qa-live-worker.mjs](../scripts/qa-live-worker.mjs) |
| VITE_ADMIN_ENVIRONMENT | Runtime/build setting; inspect consumer defaults | [scripts/dev.mjs](../scripts/dev.mjs) |
| VITE_LOCAL_INBOX | Development/QA/operator; never assume production | [scripts/dev.mjs](../scripts/dev.mjs), [src/App.tsx](../src/App.tsx) |
| VITE_POSTHOG_KEY | Public build setting (PostHog project key, shipped to browsers); `.env` locally, `/etc/directapply/build.env` live; blanked in tests/QA | [src/lib/analytics.ts](../src/lib/analytics.ts), [scripts/dev.mjs](../scripts/dev.mjs), [scripts/deploy/release.sh](../scripts/deploy/release.sh); see [Analytics](ANALYTICS-POSTHOG.md) |
| VITE_POSTHOG_HOST | Public build setting; `https://us.i.posthog.com` | [src/lib/analytics.ts](../src/lib/analytics.ts) |
| DIRECTAPPLY_QA_APP_PORT | Development/QA/operator; never assume production | [scripts/dev.mjs](../scripts/dev.mjs) |
| DIRECTAPPLY_TEST_APP_PORT | Development/QA/operator; never assume production | [scripts/dev.mjs](../scripts/dev.mjs), [scripts/step16-regression.mjs](../scripts/step16-regression.mjs) |
| DIRECTAPPLY_QA_DB_PORT | Development/QA/operator; never assume production | [scripts/dev.mjs](../scripts/dev.mjs) |
| DIRECTAPPLY_TEST_DB_PORT | Development/QA/operator; never assume production | [scripts/dev.mjs](../scripts/dev.mjs), [scripts/step16-regression.mjs](../scripts/step16-regression.mjs) |
| DIRECTAPPLY_QA_MAIL_PORT | Development/QA/operator; never assume production | [scripts/dev.mjs](../scripts/dev.mjs) |
| DIRECTAPPLY_TEST_MAIL_PORT | Development/QA/operator; never assume production | [scripts/dev.mjs](../scripts/dev.mjs), [scripts/step16-regression.mjs](../scripts/step16-regression.mjs) |
| DIRECTAPPLY_WEB_PASSWORD | Sensitive; private runtime/operator setting | [scripts/provision-runtime-logins.mjs](../scripts/provision-runtime-logins.mjs) |
| DIRECTAPPLY_WORKER_PASSWORD | Sensitive; private runtime/operator setting | [scripts/provision-runtime-logins.mjs](../scripts/provision-runtime-logins.mjs) |
| DIRECTAPPLY_FINAL_QA_CLEAN | Development/QA/operator; never assume production | [scripts/qa-live-worker.mjs](../scripts/qa-live-worker.mjs) |
| SYNC_TEST_CONFIG | Development/QA/operator; never assume production | [scripts/sync-crash-fixture.mjs](../scripts/sync-crash-fixture.mjs) |
| SYNC_DATABASE_URL | Sensitive; private runtime/operator setting | [scripts/sync-local.mjs](../scripts/sync-local.mjs) |
| SYNC_STRUCTURED_LOGS | Runtime/build setting; inspect consumer defaults | [scripts/sync-worker.mjs](../scripts/sync-worker.mjs), [server/sync/repository.ts](../server/sync/repository.ts) |
| BETTER_AUTH_SECRET | Sensitive; private runtime/operator setting | [scripts/verify-production-runtime.mjs](../scripts/verify-production-runtime.mjs), [server/worker.ts](../server/worker.ts) |
| RESEND_API_KEY | Sensitive; private runtime/operator setting | [scripts/verify-production-runtime.mjs](../scripts/verify-production-runtime.mjs), [server/worker.ts](../server/worker.ts) |
| PORT | Runtime/build setting; inspect consumer defaults | [scripts/web-health.mjs](../scripts/web-health.mjs), [server/runtime-config.mjs](../server/runtime-config.mjs) |
| NODE_ENV | Runtime/build setting; inspect consumer defaults | [server/runtime-config.mjs](../server/runtime-config.mjs) |
| TRUST_PROXY_HOST | Runtime/build setting; inspect consumer defaults | [server/runtime-config.mjs](../server/runtime-config.mjs) |
| HOST | Runtime/build setting; inspect consumer defaults | [server/runtime-config.mjs](../server/runtime-config.mjs) |
| WEB_DB_POOL_MAX | Runtime/build setting; inspect consumer defaults | [server/runtime-config.mjs](../server/runtime-config.mjs) |
| WEB_MAX_BODY_BYTES | Runtime/build setting; inspect consumer defaults | [server/runtime-config.mjs](../server/runtime-config.mjs) |
| WEB_SHUTDOWN_SECONDS | Runtime/build setting; inspect consumer defaults | [server/runtime-config.mjs](../server/runtime-config.mjs) |
| EMAIL_FROM | Runtime/build setting; inspect consumer defaults | [server/worker.ts](../server/worker.ts) |
| ASSETS | Runtime/build binding, not a conventional dotenv secret | [server/worker.ts](../server/worker.ts) |
| BETTER_AUTH_URL | Runtime/build setting; inspect consumer defaults | [server/worker.ts](../server/worker.ts) |
| DATABASE_URL | Sensitive; private runtime/operator setting | [server/worker.ts](../server/worker.ts) |
| DEV | Runtime/build binding, not a conventional dotenv secret | [src/App.tsx](../src/App.tsx) |

## Required hosted web values

- BETTER_AUTH_URL: canonical HTTPS origin, e.g. https://jobs.example.test.
- BETTER_AUTH_SECRET: cryptographically random secret, at least 32 characters; no real value here.
- DATABASE_URL: dedicated web login, PostgreSQL TLS configuration required across untrusted networks.
- RESEND_API_KEY and EMAIL_FROM: private email key and verified sender.
- `npm run dev` sends real email when RESEND_API_KEY is set; `npm run dev:local` keeps every email in the local inbox.
- ASSETS: Cloudflare binding configured by wrangler.jsonc; not a string API key.

SYNC_DATABASE_URL is required for independent worker/scheduler and health commands. The existing Node runtime's environmentValue helper optionally reads NAME_FILE for its required secrets; these are conditional file-secret names, not Cloudflare bindings. Its default HOST is loopback, PORT 3000, WEB_DB_POOL_MAX 10, WEB_MAX_BODY_BYTES 8388608 and WEB_SHUTDOWN_SECONDS 30; TRUST_PROXY_HOST is optional and must name a private proxy. These new adapter values have not passed all runtime smoke checks.

## Isolated QA

DIRECTAPPLY_TEST_APP_PORT / DB_PORT / MAIL_PORT default to 5174 / 55434 / 8026; the Step 16 runner selects 5196 / 55456 / 8048. DIRECTAPPLY_QA_APP_PORT / DB_PORT / MAIL_PORT control live-QA ports. These dynamic names are validated by qaPort in scripts/dev.mjs; they must not point destructive tests at production.

[Template](../.env.example) is operational and stays at the repository root. Changing an environment name requires updating its consumer, template where applicable, manifest and this document together.
