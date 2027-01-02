# Testing and QA evidence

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
| Search and lists | npm run test:listing; public-search.spec | Copies of one job, places in the search box, filter counts, tab titles, role page header |
| Worker runtime | npm run test:worker | Built assets; disposable DB on verifier's isolated port; emitted Worker |
| Standalone Node runtime | npm run test:runtime | Build plus disposable PostgreSQL 55458 and Node HTTP 5199; migrations/replay, restricted web/worker logins, auth/role revocation, public company profile, built frontend/API, ingress bounds and shutdown; email transport stub |
| Customer services | npm run test:customer; verify-step14-search.mjs; verify-step15-completion.mjs | Disposable DBs; fixture constraints and query checks |
| Hosted package | npm run deploy:check | Wrangler dry run, never approval to deploy |
| Schema documentation | node PROJECT_KNOWLEDGE/TOOLS/inspect-schema.mjs | Disposable PostgreSQL port 55460; exports schema only |

## Current observed results

The [QA register](QA-REPORTS/00-INDEX.md) retains exact command metadata and timestamps. The historical Step 16 run recorded **263 passed, two failed, nine expected skips**. Those two failures were desktop/mobile expectations of anonymous company-detail 404; the intended contract is a safe public active-company profile (200). The [contract review](QA-REPORTS/COMPANY-DETAIL-CONTRACT.md) documents the trace and expanded assertions. The full company suite now passes **10/10**. The later PostgreSQL-independence full run recorded 264 passed, one mobile discovery failure and nine skips; see [known issues](QA-REPORTS/KNOWN-ISSUES.md) for the current full rerun.

Clean isolated npm ci, production dependency audit and deploy:check passed in the Step 16 preparation. The standalone Node verifier now passes **16 checks**: it correctly expects role-change session revocation and verifies a fresh login, as well as provisioning, frontend/API hosting, worker startup and ingress limits. A real Node transport defect that reset oversized requests before delivering 413 was fixed by draining rejected input without buffering it. Controlled sync verification passes 34 checks. Docker startup, backup restore, hosted production smoke, real mail/alert delivery and complete launch readiness are not passed.

Historical design-system completion and customer rechecks are preserved with their own dates/scope. Do not sum repeated runs into unique test-case counts or overwrite later failures with older green reports. Browser screenshots in this handover establish rendering/route inspection only; they are not an independent full functional or accessibility pass.

## Running safely

Use a fresh QA database and dedicated fixture accounts. Never point destructive tests at a hosted production database or the persistent development cluster. If ports conflict, select the implemented QA environment overrides; do not kill another chat's server. Separate live-provider verification from controlled provider mocks and use limited legitimate requests. Scrub trace/cookie/header/private payload artifacts before sharing.


```mermaid
flowchart TB
 change["Requested change"]:::ui --> inspect["Inspect actual modules and fixtures"]:::service
 inspect --> relevant["Run meaningful affected checks"]:::service
 relevant --> regression["Broaden to relevant regression"]:::service
 regression --> pass{Observed pass?}:::service
 pass -->|No| defect["Record defect or blocked environment"]:::error
 defect --> inspect
 pass -->|Yes| evidence["Record command time scope exit status"]:::db
 evidence --> docs["Update knowledge and known issues"]:::service
 docs --> approval["Deployment still requires explicit approval"]:::infra
 classDef ui fill:#e7f0ff,stroke:#4d7ec4,color:#111;
 classDef service fill:#f0e8fc,stroke:#8d72ab,color:#111;
 classDef external fill:#fff0e1,stroke:#bc8650,color:#111;
 classDef db fill:#e4f3e8,stroke:#62a47c,color:#111;
 classDef worker fill:#fff4d5,stroke:#c2a45b,color:#111;
 classDef error fill:#fbe7e7,stroke:#bd6b6b,color:#111;
 classDef infra fill:#eceff2,stroke:#87929d,color:#111;
```
