# Product requirements and traceability

This PRD reconstructs the implemented product and explicit release requirements from source and preserved project records. Requirement IDs below are stable handover identifiers; they do not imply that an earlier PRD used identical numbering.

## Functional requirements

| ID | Requirement | Implementation | Function | Database | Test | Verification |
| --- | --- | --- | --- | --- | --- | --- |
| AUTH-001 | Registration, verification and password/session flows | [src/App.tsx](../src/App.tsx); [server/auth.ts](../server/auth.ts) | createApi | directapply_auth.user | [tests/auth.spec.ts](../tests/auth.spec.ts) | Source-inspected; refer to current suite evidence |
| AUTH-002 | Live administrator authorization and role protection | [src/admin/AdminLogin.tsx](../src/admin/AdminLogin.tsx); [server/authorization.ts](../server/authorization.ts) | createAuthorization | directapply_auth.session | [tests/admin.spec.ts](../tests/admin.spec.ts) | Source-inspected; refer to current suite evidence |
| ADM-001 | Administrator navigation and dashboard | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx); [server/companies.ts](../server/companies.ts) | createCompanyServices | public.companies | [tests/admin-foundation.spec.ts](../tests/admin-foundation.spec.ts) | Source-inspected; refer to current suite evidence |
| CMP-001 | Company creation, editing, filters and versioning | [src/admin/companies/CompanyList.tsx](../src/admin/companies/CompanyList.tsx); [server/companies/repository.ts](../server/companies/repository.ts) | createCompanyRepository | public.companies | [tests/companies.spec.ts](../tests/companies.spec.ts) | Source-inspected; refer to current suite evidence |
| ATS-001 | Provider detection, board setup and connection testing | [src/admin/ats/BoardWorkspace.tsx](../src/admin/ats/BoardWorkspace.tsx); [server/ats/service.ts](../server/ats/service.ts) | createBoardServices | public.company_boards | [tests/ats.spec.ts](../tests/ats.spec.ts) | Source-inspected; refer to current suite evidence |
| ATS-002 | Greenhouse extraction | [src/admin/ats/ExtractionDialog.tsx](../src/admin/ats/ExtractionDialog.tsx); [server/ats/extraction/engine.ts](../server/ats/extraction/engine.ts) | extractJobs | public.company_boards | [tests/extraction.spec.ts](../tests/extraction.spec.ts) | Source-inspected; refer to current suite evidence |
| ATS-003 | Lever Global/EU and Ashby adapters | [src/admin/ats/ExtractionDialog.tsx](../src/admin/ats/ExtractionDialog.tsx); [server/ats/extraction/lever.ts](../server/ats/extraction/lever.ts) | lever | public.company_boards | [tests/providers.spec.ts](../tests/providers.spec.ts) | Source-inspected; refer to current suite evidence |
| NRM-001 | Deterministic normalization and versioned rules | [src/admin/normalization/NormalizationPage.tsx](../src/admin/normalization/NormalizationPage.tsx); [server/normalization/engine.ts](../server/normalization/engine.ts) | Normalizer | public.normalization_rules | [tests/normalization-integration.spec.ts](../tests/normalization-integration.spec.ts) | Source-inspected; refer to current suite evidence |
| JOB-001 | Transactional storage and stable-source deduplication | [src/admin/jobs/StoredJobs.tsx](../src/admin/jobs/StoredJobs.tsx); [server/jobs/repository.ts](../server/jobs/repository.ts) | createJobRepository | public.jobs | [tests/ingestion.spec.ts](../tests/ingestion.spec.ts) | Source-inspected; refer to current suite evidence |
| JOB-002 | Manual jobs, publication, overrides and closure | [src/admin/jobs/JobDetails.tsx](../src/admin/jobs/JobDetails.tsx); [server/jobs/management.ts](../server/jobs/management.ts) | createJobManagement | public.job_overrides | [tests/job-management.spec.ts](../tests/job-management.spec.ts) | Source-inspected; refer to current suite evidence |
| JOB-003 | Duplicate candidates and reversible suppression | [src/admin/jobs/DuplicateReview.tsx](../src/admin/jobs/DuplicateReview.tsx); [server/jobs/duplicate-management.ts](../server/jobs/duplicate-management.ts) | createDuplicateManagement | public.job_duplicate_candidates | [tests/job-management.spec.ts](../tests/job-management.spec.ts) | Source-inspected; refer to current suite evidence |
| SYN-001 | Company daily schedules and Sync Now | [src/admin/SynchronizationPage.tsx](../src/admin/SynchronizationPage.tsx); [server/sync/company-schedules.ts](../server/sync/company-schedules.ts) | createCompanyScheduleRepository | public.company_sync_schedules | [tests/synchronization.spec.ts](../tests/synchronization.spec.ts) | Source-inspected; refer to current suite evidence |
| SYN-002 | Durable queue, fenced attempts and worker recovery | [src/admin/SynchronizationPage.tsx](../src/admin/SynchronizationPage.tsx); [server/sync/worker.ts](../server/sync/worker.ts) | createSyncWorker | public.sync_runs | [scripts/verify-sync.mjs](../scripts/verify-sync.mjs) | Source-inspected; refer to current suite evidence |
| OPS-001 | CSV company import, mapping, confirmation and retries | [src/admin/imports/CompanyImportPage.tsx](../src/admin/imports/CompanyImportPage.tsx); [server/imports/repository.ts](../server/imports/repository.ts) | createImportRepository | public.company_import_batches | [tests/admin-completion.spec.ts](../tests/admin-completion.spec.ts) | Source-inspected; refer to current suite evidence |
| OPS-002 | Monitoring, in-app alerts, users and audit | [src/admin/AdministrationPages.tsx](../src/admin/AdministrationPages.tsx); [server/monitoring/repository.ts](../server/monitoring/repository.ts) | createMonitoringRepository | public.operational_alerts | [tests/admin-completion.spec.ts](../tests/admin-completion.spec.ts) | Source-inspected; refer to current suite evidence |
| INT-001 | Role taxonomy, skills, classification and protected corrections | [src/admin/intelligence/IntelligencePage.tsx](../src/admin/intelligence/IntelligencePage.tsx); [server/intelligence/engine.ts](../server/intelligence/engine.ts) | classify | public.job_classifications | [tests/intelligence.spec.ts](../tests/intelligence.spec.ts) | Source-inspected; refer to current suite evidence |
| CUS-001 | Customer onboarding, preferences and profile | [src/customer/OnboardingPage.tsx](../src/customer/OnboardingPage.tsx); [server/customer/repository.ts](../server/customer/repository.ts) | createCustomerRepository | public.customer_profiles | [tests/customer.spec.ts](../tests/customer.spec.ts) | Source-inspected; refer to current suite evidence |
| SRC-001 | Guest search, filters, suggestions and recent jobs | [src/customer/ExplorePage.tsx](../src/customer/ExplorePage.tsx); [server/customer/search.ts](../server/customer/search.ts) | searchPublicJobs | public.job_effective_values | [tests/customer-discovery.spec.ts](../tests/customer-discovery.spec.ts) | Source-inspected; refer to current suite evidence |
| MAT-001 | Deterministic personalized recommendations | [src/customer/CustomerHomePage.tsx](../src/customer/CustomerHomePage.tsx); [server/customer/matching.ts](../server/customer/matching.ts) | getPersonalizedRecommendations | public.customer_job_preferences | [tests/customer-discovery.spec.ts](../tests/customer-discovery.spec.ts) | Source-inspected; refer to current suite evidence |
| SAV-001 | Persistent bookmarks and unavailable-job states | [src/customer/SavedJobsPage.tsx](../src/customer/SavedJobsPage.tsx); [server/customer/saved-jobs.ts](../server/customer/saved-jobs.ts) | createSavedJobsRepository | public.saved_jobs | [tests/customer-completion.spec.ts](../tests/customer-completion.spec.ts) | Source-inspected; refer to current suite evidence |
| CUS-002 | Public job detail and employer application links | [src/customer/JobDetailPage.tsx](../src/customer/JobDetailPage.tsx); [server/customer/job-detail.ts](../server/customer/job-detail.ts) | getPublicJobDetail | public.job_application_clicks | [tests/customer-completion.spec.ts](../tests/customer-completion.spec.ts) | Source-inspected; refer to current suite evidence |
| CUS-003 | Company directory and company profiles | [src/customer/CompaniesPages.tsx](../src/customer/CompaniesPages.tsx); [server/customer/companies-directory.ts](../server/customer/companies-directory.ts) | listPublicCompanies | public.companies | [tests/customer-completion.spec.ts](../tests/customer-completion.spec.ts) | Source-inspected; refer to current suite evidence |
| CUS-004 | Customer reports and administrator review | [src/admin/jobs/JobReports.tsx](../src/admin/jobs/JobReports.tsx); [server/jobs/management-reports.ts](../server/jobs/management-reports.ts) | createJobReportsAdmin | public.job_reports | [tests/customer-completion.spec.ts](../tests/customer-completion.spec.ts) | Source-inspected; refer to current suite evidence |
| SEO-001 | Server-rendered job/company metadata, canonical URLs and sitemap | [src/customer/JobDetailPage.tsx](../src/customer/JobDetailPage.tsx); [server/customer/seo.ts](../server/customer/seo.ts) | renderPublicSeoHtmlResponse | public.jobs | [tests/customer-completion.spec.ts](../tests/customer-completion.spec.ts) | Source-inspected; refer to current suite evidence |
| DS-001 | Shared theme and accessible locally owned UI | [src/DesignSystem.tsx](../src/DesignSystem.tsx); [scripts/check-design-tokens.mjs](../scripts/check-design-tokens.mjs) | auditStylesheet | None | [tests/design-system.spec.ts](../tests/design-system.spec.ts) | Source-inspected; refer to current suite evidence |

## Nonfunctional and release requirements

| ID | Requirement | Implementation / verification boundary |
| --- | --- | --- |
| SEC-001 | Server-enforced roles, ownership and trusted mutation origins | Auth and authorization source; authorization regressions; no client-only gate |
| SEC-002 | No source/private profile leakage; sanitize imported HTML | Public projections, sanitization and regression cases |
| DATA-001 | Stable identities, transactional ingestion and preserved discovery dates | Source uniqueness, job repository and lifecycle tests |
| DATA-002 | Failed or incomplete snapshots cannot mass-close valid jobs | Worker reconciliation and anomaly controls |
| UX-001 | Mobile customer and desktop administrator usability | Shared system, responsive regression and isolated screenshots; not a complete WCAG certification |
| PERF-001 | Measure search, matching and ingestion on representative scale | Historical benchmarks exist; fresh production capacity is unverified |
| OPS-003 | Persistent queue, bounded retries, heartbeats and recovery | Implemented Node/pg-boss services; host restart policy unconfigured |
| REL-001 | Repeatable deploy, backup restore and rollback | Partially implemented Step 16; launch blocker |
| REL-002 | Explicit approval before public deployment | No deployment performed by this handover |
| DOC-001 | Self-contained source-linked developer knowledge | This folder and executable validation tools |

## Personas

- A: Product/UX design, US/UK, remote/hybrid, full-time, mid-level.
- B: Software/backend engineering, Canada/Germany, remote, full-time/contract, senior.
- C: Data/business analysis, India, flexible workplace, full-time/internship, entry.
- D: Open roles, unrestricted geography and flexible employment/experience.

These are controlled QA personas from customer requirements and tests, not claimed real users. Explicit geographic conflicts must remain excluded; unknown restrictions are not confirmed compatibility. See [matching](18-SEARCH-MATCHING.md).

## Acceptance

For a feature change, inspect the mapped service, keep its data/authorization contracts, run meaningful tests and update the relevant requirement and evidence. Public launch additionally needs resolved critical defects, accepted legal/content constraints, a working approved host, measured capacity, secured secrets, tested restore, monitoring delivery and documented rollback. Local source presence cannot satisfy hosted-release criteria.
