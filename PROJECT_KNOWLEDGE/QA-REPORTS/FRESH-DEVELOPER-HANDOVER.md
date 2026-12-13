# Fresh developer handover simulation

Performed against repository files and centralized documentation, without relying on earlier chat messages. This is an answer-location simulation, not a claim that an independent human completed onboarding. Isolated browser startup, migrated PostgreSQL and eight screenshots demonstrate local operation; clean-install evidence is linked from testing. Production deployment/recovery remain explicit unknowns.

| # | Question | Accurate answer | Independent reference |
| --- | --- | --- | --- |
| 1 | What does DirectApply do? | Imports official employer jobs, normalizes/reviews them, supports discovery and matching, and links to employer applications. | [Read](../01-PROJECT-OVERVIEW.md) |
| 2 | How is the project organized? | React UI in src; shared API/domain code in server; migrations and launchers in scripts; tests in tests. | [Read](../04-CODEBASE-MAP.md) |
| 3 | How do I run it? | Use the package engine, npm ci, npm run dev; private persistent local PostgreSQL and mailbox are created by the launcher. | [Read](../26-DEVELOPER-HANDBOOK.md) |
| 4 | Where is the administrator application? | src/admin/AdminApp.tsx at /admin/*, protected by live role/session guards. | [Read](../13-ADMIN-APPLICATION.md) |
| 5 | Where is the customer application? | src/customer/CustomerApp.tsx; /home, /explore, /companies, /saved and /profile. | [Read](../14-CUSTOMER-APPLICATION.md) |
| 6 | How are they connected? | Same createApi and PostgreSQL; publication/overrides affect eligible public projections. | [Read](../15-ADMIN-CUSTOMER-CONNECTION.md) |
| 7 | How does authentication work? | Better Auth email/password, verification/reset and cookies; current role/verification/ban status checked for private APIs. | [Read](../16-AUTHENTICATION-SECURITY.md) |
| 8 | How do I create an administrator? | Register/verify a dedicated account; use operator admin:role with actual user ID and matching confirmation email. No default password. | [Read](../26-DEVELOPER-HANDBOOK.md) |
| 9 | Where are the API routes? | server/auth.ts dispatches domain factories. endpoints.json indexes 209 method/path operations; auth registry separate. | [Read](../08-INTERNAL-API-REFERENCE.md) |
| 10 | Which external APIs are used? | Greenhouse, Lever global/EU, Ashby and Resend email; font loading is an external dependency. | [Read](../09-EXTERNAL-API-INTEGRATIONS.md) |
| 11 | How are external APIs connected? | Approved board config and HTTPS host validation, bounded request helper, provider adapters, extraction result and normalizer. | [Read](../09-EXTERNAL-API-INTEGRATIONS.md) |
| 12 | How are companies stored? | public.companies with related ATS board and schedule/configuration records; exact FK/column catalog comes from migrated schema. | [Read](../07-DATABASE-SCHEMA.md) |
| 13 | How are jobs extracted? | ATS extraction engine invokes provider-specific adapters and records snapshot completeness. | [Read](../10-COMPLETE-DATA-FLOW.md) |
| 14 | How are jobs normalized? | Deterministic Normalizer with versioned rules, source evidence, unknown values and review warnings. | [Read](../12-NORMALIZATION-ENGINE.md) |
| 15 | How are duplicates prevented? | Stable provider/board/external identity and DB uniqueness plus explicit administrative duplicate review; similar titles alone are not identity. | [Read](../11-BUSINESS-RULES.md) |
| 16 | How are jobs stored? | Transactional idempotent ingestion, child locations/salaries and separate effective/override state; inspect actual per-table contracts. | [Read](../07-DATABASE-SCHEMA.md) |
| 17 | How are jobs published? | Validated admin publication and shared customer-eligibility policy; imported is not automatically public by default. | [Read](../11-BUSINESS-RULES.md) |
| 18 | How are jobs closed? | Only accepted complete snapshots may reconcile missing jobs, subject to thresholds, grace and anomaly protection. | [Read](../17-WORKERS-SYNCHRONIZATION.md) |
| 19 | How are jobs reopened? | Returning source identity updates the same job; eligibility and publication restrictions still apply. | [Read](../17-WORKERS-SYNCHRONIZATION.md) |
| 20 | How do background workers operate? | Independent Node, pg-boss durable queues, leases/fencing and bounded retries; not an in-request browser timer. | [Read](../17-WORKERS-SYNCHRONIZATION.md) |
| 21 | How does the scheduler operate? | Creates due synchronization intents using company-local configured schedules and eligible boards. | [Read](../17-WORKERS-SYNCHRONIZATION.md) |
| 22 | How does search work? | Eligible effective job projection, normalized filters/facets and PostgreSQL search/ranking with deterministic pagination. | [Read](../18-SEARCH-MATCHING.md) |
| 23 | How does personalized matching work? | Versioned preferences and weighted applicable dimensions, related/family/category factors, explicit fallbacks and stable ties. | [Read](../18-SEARCH-MATCHING.md) |
| 24 | How are saved jobs stored? | Owned user/job relationship with unique stable identity; closed/hidden opportunities show availability restrictions. | [Read](../14-CUSTOMER-APPLICATION.md) |
| 25 | Where should I modify a job card? | src/components/customer/JobCard.tsx and shared UI/theme contracts; trace callers in CODEBASE. | [Read](../04-CODEBASE-MAP.md) |
| 26 | Where should I modify search filters? | Explore page and customer filter components, shared query types and server/customer/search.ts; retain URL/API parity. | [Read](../18-SEARCH-MATCHING.md) |
| 27 | How do I add a new ATS provider? | Extend registry/config, allowed host/request policy, extraction adapter/contracts, tests, and external integration/data-flow docs together. | [Read](../26-DEVELOPER-HANDBOOK.md) |
| 28 | How do I debug synchronization? | Inspect local health, task intent/queue/lease/history, provider result completeness and eligibility; never bypass lifecycle protections. | [Read](../25-TROUBLESHOOTING.md) |
| 29 | How do I run tests? | Use listed npm scripts and isolated QA ports; distinguish historical evidence from a new successful run. | [Read](../22-TESTING-QA.md) |
| 30 | How do I deploy the application? | Standalone npm start serves frontend/API with core PostgreSQL and a worker on one host; local runtime checks pass. Cloudflare packaging is optional. Public host/TLS/mail/recovery setup and release authorization remain required. | [Read](../STANDALONE-POSTGRESQL.md) |
| 31 | How do I restore the database? | No verified recovery exists yet. Identify the host/authorized backup and isolated target, use compatible pg_restore, rehearse/validate before any production switch. Do not invent a restore script. | [Read](../21-DEPLOYMENT-INFRASTRUCTURE.md) |
| 32 | What features are incomplete? | Step 16 regression failures, Node smoke, production infrastructure, backup/restore, CI/Docker, external alerts and real launch/beta checks. | [Read](../23-PROJECT-STATUS.md) |
| 33 | What technical decisions must be preserved? | Official application links, stable identity, source/override separation, snapshot safety, live authorization and shared eligibility; rationale evidence/inference labelled. | [Read](../24-TECHNICAL-DECISIONS.md) |
| 34 | Which documents must change with code? | Update the affected chapter, PRD/status/changelog, manifest and diagrams for routes/APIs/schema/provider/normalizer/matching/UI/env/worker/auth/infra changes. | [Read](../27-AI-AGENT-INSTRUCTIONS.md) |

Result: all 34 questions have an accurate implementation or explicitly unavailable answer. A missing production recovery capability is an operational blocker, not a reason to fabricate instructions.
