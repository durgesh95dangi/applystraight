# Visual diagram index

All diagrams are editable Mermaid sources, generated from the inspected implementation and accompanied by source mappings. The database diagram comes from actual isolated schema introspection. Missing production capabilities are explicitly labelled rather than drawn as existing services.

## Visual legend

```mermaid
flowchart LR
 UI[User interface]:::ui
 API[Internal API or service]:::service
 EXT[External service]:::external
 DB[(Persistent data)]:::db
 WORK[Background work]:::worker
 ERR[Error or restricted]:::error
 INF[Infrastructure or proposal]:::infra

 classDef ui fill:#e7f0ff,stroke:#4d7ec4,color:#111;
 classDef service fill:#f0e8fc,stroke:#8d72ab,color:#111;
 classDef external fill:#fff0e1,stroke:#bc8650,color:#111;
 classDef db fill:#e4f3e8,stroke:#62a47c,color:#111;
 classDef worker fill:#fff4d5,stroke:#c2a45b,color:#111;
 classDef error fill:#fbe7e7,stroke:#bd6b6b,color:#111;
 classDef infra fill:#eceff2,stroke:#87929d,color:#111;
```

Sequence, state and ER diagrams retain native Mermaid notation; their node roles are defined by labels. Solid arrows mean implemented interactions. Dotted arrows and NOT IMPLEMENTED labels identify proposals or unavailable infrastructure.

## 01-SYSTEM-CONTEXT

[Editable source](01-SYSTEM-CONTEXT.mmd) · [SVG preview](PREVIEWS/01-SYSTEM-CONTEXT.svg)

Implementation mapping: src/App.tsx; server/auth.ts; scripts/sync-worker.mjs.

## 02-COMPLETE-SYSTEM-ARCHITECTURE

[Editable source](02-COMPLETE-SYSTEM-ARCHITECTURE.mmd) · [SVG preview](PREVIEWS/02-COMPLETE-SYSTEM-ARCHITECTURE.svg)

Implementation mapping: server/auth.ts; server/sync/worker.ts; scripts/migrate.mjs.

## 03-FRONTEND-BACKEND-ARCHITECTURE

[Editable source](03-FRONTEND-BACKEND-ARCHITECTURE.mmd) · [SVG preview](PREVIEWS/03-FRONTEND-BACKEND-ARCHITECTURE.svg)

Implementation mapping: src/main.tsx; src/admin/AdminApp.tsx; src/customer/CustomerApp.tsx; server/worker.ts.

## 04-SHARED-SERVICES-ARCHITECTURE

[Editable source](04-SHARED-SERVICES-ARCHITECTURE.mmd) · [SVG preview](PREVIEWS/04-SHARED-SERVICES-ARCHITECTURE.svg)

Implementation mapping: server/auth.ts; server/jobs/effective.ts; server/customer/eligibility.ts.

## 05-ADMIN-CUSTOMER-CONNECTION

[Editable source](05-ADMIN-CUSTOMER-CONNECTION.mmd) · [SVG preview](PREVIEWS/05-ADMIN-CUSTOMER-CONNECTION.svg)

Implementation mapping: src/admin/intelligence/IntelligencePage.tsx; server/intelligence/worker.ts; server/intelligence/repository.ts; server/customer/matching.ts.

## 06-PUBLIC-APPLICATION-SITEMAP

[Editable source](06-PUBLIC-APPLICATION-SITEMAP.mmd) · [SVG preview](PREVIEWS/06-PUBLIC-APPLICATION-SITEMAP.svg)

Implementation mapping: src/App.tsx; src/customer/CustomerApp.tsx.

## 07-ADMIN-INFORMATION-ARCHITECTURE

[Editable source](07-ADMIN-INFORMATION-ARCHITECTURE.mmd) · [SVG preview](PREVIEWS/07-ADMIN-INFORMATION-ARCHITECTURE.svg)

Implementation mapping: src/admin/AdminApp.tsx; src/admin/navigation.ts.

## 08-CUSTOMER-INFORMATION-ARCHITECTURE

[Editable source](08-CUSTOMER-INFORMATION-ARCHITECTURE.mmd) · [SVG preview](PREVIEWS/08-CUSTOMER-INFORMATION-ARCHITECTURE.svg)

Implementation mapping: src/components/customer/CustomerNavigation.tsx; src/customer/CustomerApp.tsx.

## 09-ROUTE-AND-LAYOUT-RELATIONSHIPS

[Editable source](09-ROUTE-AND-LAYOUT-RELATIONSHIPS.mmd) · [SVG preview](PREVIEWS/09-ROUTE-AND-LAYOUT-RELATIONSHIPS.svg)

Implementation mapping: src/main.tsx; src/App.tsx; src/customer/CustomerApp.tsx.

## 10-DATABASE-ER-DIAGRAM

[Editable source](10-DATABASE-ER-DIAGRAM.mmd) · [SVG preview](PREVIEWS/10-DATABASE-ER-DIAGRAM.svg)

Implementation mapping: DATABASE-REFERENCE/schema.json - all actual migrated tables, columns and foreign keys.

## 11-INTERNAL-API-ARCHITECTURE

[Editable source](11-INTERNAL-API-ARCHITECTURE.mmd) · [SVG preview](PREVIEWS/11-INTERNAL-API-ARCHITECTURE.svg)

Implementation mapping: server/auth.ts; API-EXAMPLES/endpoints.json.

## 12-EXTERNAL-API-INTEGRATIONS

[Editable source](12-EXTERNAL-API-INTEGRATIONS.mmd) · [SVG preview](PREVIEWS/12-EXTERNAL-API-INTEGRATIONS.svg)

Implementation mapping: src/shared/ats.ts; server/ats/http.ts; server/worker.ts; index.html.

## 13-API-TO-DATABASE-FLOW

[Editable source](13-API-TO-DATABASE-FLOW.mmd) · [SVG preview](PREVIEWS/13-API-TO-DATABASE-FLOW.svg)

Implementation mapping: server/authorization.ts; server/companies/repository.ts.

## 14-COMPLETE-JOB-DATA-FLOW

[Editable source](14-COMPLETE-JOB-DATA-FLOW.mmd) · [SVG preview](PREVIEWS/14-COMPLETE-JOB-DATA-FLOW.svg)

Implementation mapping: server/ats/extraction/engine.ts; server/jobs/repository.ts; server/jobs/effective.ts; server/customer/search.ts.

## 15-GREENHOUSE-EXTRACTION

[Editable source](15-GREENHOUSE-EXTRACTION.mmd) · [SVG preview](PREVIEWS/15-GREENHOUSE-EXTRACTION.svg)

Implementation mapping: src/shared/ats.ts; server/ats/extraction/greenhouse.ts.

## 16-LEVER-EXTRACTION

[Editable source](16-LEVER-EXTRACTION.mmd) · [SVG preview](PREVIEWS/16-LEVER-EXTRACTION.svg)

Implementation mapping: src/shared/ats.ts; server/ats/extraction/lever.ts; server/ats/extraction/engine.ts.

## 17-ASHBY-EXTRACTION

[Editable source](17-ASHBY-EXTRACTION.mmd) · [SVG preview](PREVIEWS/17-ASHBY-EXTRACTION.svg)

Implementation mapping: server/ats/extraction/ashby.ts; src/shared/ats.ts.

## 18-NORMALIZATION-ENGINE

[Editable source](18-NORMALIZATION-ENGINE.mmd) · [SVG preview](PREVIEWS/18-NORMALIZATION-ENGINE.svg)

Implementation mapping: server/normalization/engine.ts; server/normalization/quality.ts.

## 19-INGESTION-AND-DEDUPLICATION

[Editable source](19-INGESTION-AND-DEDUPLICATION.mmd) · [SVG preview](PREVIEWS/19-INGESTION-AND-DEDUPLICATION.svg)

Implementation mapping: server/jobs/repository.ts; server/jobs/runs.ts; server/jobs/effective.ts.

## 20-JOB-PUBLICATION-FLOW

[Editable source](20-JOB-PUBLICATION-FLOW.mmd) · [SVG preview](PREVIEWS/20-JOB-PUBLICATION-FLOW.svg)

Implementation mapping: server/jobs/management.ts; server/jobs/effective.ts.

## 21-JOB-LIFECYCLE-STATE-MACHINE

[Editable source](21-JOB-LIFECYCLE-STATE-MACHINE.mmd) · [SVG preview](PREVIEWS/21-JOB-LIFECYCLE-STATE-MACHINE.svg)

Implementation mapping: server/sync/worker.ts reconcile; JOB_LIFECYCLE_RULES historical reference.

## 22-ADMIN-OVERRIDE-FLOW

[Editable source](22-ADMIN-OVERRIDE-FLOW.mmd) · [SVG preview](PREVIEWS/22-ADMIN-OVERRIDE-FLOW.svg)

Implementation mapping: server/jobs/management.ts; server/jobs/effective.ts.

## 23-ADMIN-LOGIN-FLOW

[Editable source](23-ADMIN-LOGIN-FLOW.mmd) · [SVG preview](PREVIEWS/23-ADMIN-LOGIN-FLOW.svg)

Implementation mapping: src/admin/AdminLogin.tsx; server/authorization.ts.

## 24-COMPANY-CREATION-FLOW

[Editable source](24-COMPANY-CREATION-FLOW.mmd) · [SVG preview](PREVIEWS/24-COMPANY-CREATION-FLOW.svg)

Implementation mapping: src/admin/companies/CompanyForm.tsx; server/companies.ts.

## 25-ATS-CONFIGURATION-FLOW

[Editable source](25-ATS-CONFIGURATION-FLOW.mmd) · [SVG preview](PREVIEWS/25-ATS-CONFIGURATION-FLOW.svg)

Implementation mapping: server/ats/service.ts; server/ats/receipt.ts; src/shared/ats.ts.

## 26-MANUAL-JOB-IMPORT-FLOW

[Editable source](26-MANUAL-JOB-IMPORT-FLOW.mmd) · [SVG preview](PREVIEWS/26-MANUAL-JOB-IMPORT-FLOW.svg)

Implementation mapping: server/jobs/service.ts; server/jobs/management.ts.

## 27-BULK-COMPANY-IMPORT-FLOW

[Editable source](27-BULK-COMPANY-IMPORT-FLOW.mmd) · [SVG preview](PREVIEWS/27-BULK-COMPANY-IMPORT-FLOW.svg)

Implementation mapping: server/imports/repository.ts; server/imports/worker.ts.

## 28-ADMIN-JOB-MANAGEMENT-FLOW

[Editable source](28-ADMIN-JOB-MANAGEMENT-FLOW.mmd) · [SVG preview](PREVIEWS/28-ADMIN-JOB-MANAGEMENT-FLOW.svg)

Implementation mapping: src/admin/jobs/JobList.tsx; server/jobs/management.ts.

## 29-MONITORING-AND-ALERTS-FLOW

[Editable source](29-MONITORING-AND-ALERTS-FLOW.mmd) · [SVG preview](PREVIEWS/29-MONITORING-AND-ALERTS-FLOW.svg)

Implementation mapping: server/monitoring/repository.ts; src/shared/admin.ts.

## 30-CUSTOMER-REGISTRATION-FLOW

[Editable source](30-CUSTOMER-REGISTRATION-FLOW.mmd) · [SVG preview](PREVIEWS/30-CUSTOMER-REGISTRATION-FLOW.svg)

Implementation mapping: src/App.tsx; server/auth.ts.

## 31-CUSTOMER-LOGIN-FLOW

[Editable source](31-CUSTOMER-LOGIN-FLOW.mmd) · [SVG preview](PREVIEWS/31-CUSTOMER-LOGIN-FLOW.svg)

Implementation mapping: src/App.tsx; src/lib/customer/session.tsx.

## 32-CUSTOMER-ONBOARDING-FLOW

[Editable source](32-CUSTOMER-ONBOARDING-FLOW.mmd) · [SVG preview](PREVIEWS/32-CUSTOMER-ONBOARDING-FLOW.svg)

Implementation mapping: src/customer/OnboardingPage.tsx; server/customer/repository.ts.

## 33-CUSTOMER-DISCOVERY-FLOW

[Editable source](33-CUSTOMER-DISCOVERY-FLOW.mmd) · [SVG preview](PREVIEWS/33-CUSTOMER-DISCOVERY-FLOW.svg)

Implementation mapping: src/customer/CustomerHomePage.tsx; src/customer/ExplorePage.tsx.

## 34-JOB-SEARCH-AND-FILTERING

[Editable source](34-JOB-SEARCH-AND-FILTERING.mmd) · [SVG preview](PREVIEWS/34-JOB-SEARCH-AND-FILTERING.svg)

Implementation mapping: src/shared/jobs-discovery.ts; server/customer/search.ts.

## 35-PERSONALIZED-MATCHING

[Editable source](35-PERSONALIZED-MATCHING.mmd) · [SVG preview](PREVIEWS/35-PERSONALIZED-MATCHING.svg)

Implementation mapping: server/customer/matching.ts; src/shared/jobs-discovery.ts.

## 36-JOB-DETAIL-AND-APPLICATION

[Editable source](36-JOB-DETAIL-AND-APPLICATION.mmd) · [SVG preview](PREVIEWS/36-JOB-DETAIL-AND-APPLICATION.svg)

Implementation mapping: server/customer/job-detail.ts; src/customer/JobDetailPage.tsx.

## 37-SAVED-JOB-FLOW

[Editable source](37-SAVED-JOB-FLOW.mmd) · [SVG preview](PREVIEWS/37-SAVED-JOB-FLOW.svg)

Implementation mapping: src/lib/customer/saved.tsx; server/customer/saved-jobs.ts.

## 38-COMPANY-DISCOVERY-FLOW

[Editable source](38-COMPANY-DISCOVERY-FLOW.mmd) · [SVG preview](PREVIEWS/38-COMPANY-DISCOVERY-FLOW.svg)

Implementation mapping: src/customer/CompaniesPages.tsx; server/customer/companies-directory.ts.

## 39-CUSTOMER-REPORT-FLOW

[Editable source](39-CUSTOMER-REPORT-FLOW.mmd) · [SVG preview](PREVIEWS/39-CUSTOMER-REPORT-FLOW.svg)

Implementation mapping: server/customer/job-detail.ts; server/jobs/management-reports.ts.

## 40-WORKER-ARCHITECTURE

[Editable source](40-WORKER-ARCHITECTURE.mmd) · [SVG preview](PREVIEWS/40-WORKER-ARCHITECTURE.svg)

Implementation mapping: server/sync/worker.ts; server/imports/worker.ts; server/intelligence/worker.ts.

## 41-SCHEDULER-FLOW

[Editable source](41-SCHEDULER-FLOW.mmd) · [SVG preview](PREVIEWS/41-SCHEDULER-FLOW.svg)

Implementation mapping: server/sync/company-schedules.ts; server/sync/repository.ts; scripts/sync-worker.mjs.

## 42-QUEUE-PROCESSING-FLOW

[Editable source](42-QUEUE-PROCESSING-FLOW.mmd) · [SVG preview](PREVIEWS/42-QUEUE-PROCESSING-FLOW.svg)

Implementation mapping: server/sync/worker.ts; server/imports/worker.ts.

## 43-AUTOMATED-SYNCHRONIZATION

[Editable source](43-AUTOMATED-SYNCHRONIZATION.mmd) · [SVG preview](PREVIEWS/43-AUTOMATED-SYNCHRONIZATION.svg)

Implementation mapping: server/sync/worker.ts processTask and reconcile.

## 44-RETRY-AND-FAILURE-RECOVERY

[Editable source](44-RETRY-AND-FAILURE-RECOVERY.mmd) · [SVG preview](PREVIEWS/44-RETRY-AND-FAILURE-RECOVERY.svg)

Implementation mapping: server/sync/worker.ts; server/sync/repository.ts.

## 45-JOB-CLOSURE-AND-REOPENING

[Editable source](45-JOB-CLOSURE-AND-REOPENING.mmd) · [SVG preview](PREVIEWS/45-JOB-CLOSURE-AND-REOPENING.svg)

Implementation mapping: server/sync/worker.ts reconcile; server/jobs/effective.ts.

## 46-AUTHENTICATION-ARCHITECTURE

[Editable source](46-AUTHENTICATION-ARCHITECTURE.mmd) · [SVG preview](PREVIEWS/46-AUTHENTICATION-ARCHITECTURE.svg)

Implementation mapping: server/auth.ts; server/authorization.ts.

## 47-AUTHORIZATION-FLOW

[Editable source](47-AUTHORIZATION-FLOW.mmd) · [SVG preview](PREVIEWS/47-AUTHORIZATION-FLOW.svg)

Implementation mapping: server/authorization.ts; server/auth.ts checkOrigin.

## 48-SESSION-LIFECYCLE

[Editable source](48-SESSION-LIFECYCLE.mmd) · [SVG preview](PREVIEWS/48-SESSION-LIFECYCLE.svg)

Implementation mapping: server/auth.ts session and emailAndPassword; server/authorization.ts.

## 49-SECURITY-TRUST-BOUNDARIES

[Editable source](49-SECURITY-TRUST-BOUNDARIES.mmd) · [SVG preview](PREVIEWS/49-SECURITY-TRUST-BOUNDARIES.svg)

Implementation mapping: server/input.ts; server/ats/http.ts; server/customer/eligibility.ts.

## 50-LOCAL-DEVELOPMENT-ARCHITECTURE

[Editable source](50-LOCAL-DEVELOPMENT-ARCHITECTURE.mmd) · [SVG preview](PREVIEWS/50-LOCAL-DEVELOPMENT-ARCHITECTURE.svg)

Implementation mapping: scripts/dev.mjs; scripts/sync-local.mjs.

## 51-PRODUCTION-DEPLOYMENT

[Editable source](51-PRODUCTION-DEPLOYMENT.mmd) · [SVG preview](PREVIEWS/51-PRODUCTION-DEPLOYMENT.svg)

Implementation mapping: server/worker.ts; wrangler.jsonc; scripts/sync-worker.mjs; server/web-runtime.mjs.

## 52-DOCKER-SERVICE-ARCHITECTURE

[Editable source](52-DOCKER-SERVICE-ARCHITECTURE.mmd) · [SVG preview](PREVIEWS/52-DOCKER-SERVICE-ARCHITECTURE.svg)

Implementation mapping: Inspected repository inventory; no container configuration exists.

## 53-CICD-DEPLOYMENT-FLOW

[Editable source](53-CICD-DEPLOYMENT-FLOW.mmd) · [SVG preview](PREVIEWS/53-CICD-DEPLOYMENT-FLOW.svg)

Implementation mapping: package.json; scripts/step16-regression.mjs; no hosted CI workflow configured.

## 54-DATABASE-BACKUP-RESTORE

[Editable source](54-DATABASE-BACKUP-RESTORE.mmd) · [SVG preview](PREVIEWS/54-DATABASE-BACKUP-RESTORE.svg)

Implementation mapping: No repository backup or restore command exists; database tools downloaded during unfinished Step 16 are not a successful drill.

## 55-TESTING-REGRESSION-FLOW

[Editable source](55-TESTING-REGRESSION-FLOW.mmd) · [SVG preview](PREVIEWS/55-TESTING-REGRESSION-FLOW.svg)

Implementation mapping: package.json; tests; QA-REPORTS.

## 56-DEVELOPER-WORKFLOW

[Editable source](56-DEVELOPER-WORKFLOW.mmd) · [SVG preview](PREVIEWS/56-DEVELOPER-WORKFLOW.svg)

Implementation mapping: 26-DEVELOPER-HANDBOOK.md; 27-AI-AGENT-INSTRUCTIONS.md.

## 57-DOCUMENTATION-MAINTENANCE

[Editable source](57-DOCUMENTATION-MAINTENANCE.mmd) · [SVG preview](PREVIEWS/57-DOCUMENTATION-MAINTENANCE.svg)

Implementation mapping: TOOLS/inspect-repository.mjs; TOOLS/inspect-schema.mjs; TOOLS/validate.mjs.

