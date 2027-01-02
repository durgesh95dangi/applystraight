# Actual codebase map

Generated from the repository source, excluding dependencies, built output, private environments, raw QA artifacts and the knowledge base itself. Static dependencies and SQL references are navigation aids, not complete runtime call graphs.

## Where to modify a feature

| ID | Feature | UI | Service / symbol | Database | Test |
| --- | --- | --- | --- | --- | --- |
| AUTH-001 | Registration, verification and password/session flows | [src/App.tsx](../src/App.tsx) | [server/auth.ts](../server/auth.ts) · createApi | directapply_auth.user | [tests/auth.spec.ts](../tests/auth.spec.ts) |
| AUTH-002 | Live administrator authorization and role protection | [src/admin/AdminLogin.tsx](../src/admin/AdminLogin.tsx) | [server/authorization.ts](../server/authorization.ts) · createAuthorization | directapply_auth.session | [tests/admin.spec.ts](../tests/admin.spec.ts) |
| ADM-001 | Administrator navigation and dashboard | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) | [server/companies.ts](../server/companies.ts) · createCompanyServices | public.companies | [tests/admin-foundation.spec.ts](../tests/admin-foundation.spec.ts) |
| CMP-001 | Company creation, editing, filters and versioning | [src/admin/companies/CompanyList.tsx](../src/admin/companies/CompanyList.tsx) | [server/companies/repository.ts](../server/companies/repository.ts) · createCompanyRepository | public.companies | [tests/companies.spec.ts](../tests/companies.spec.ts) |
| ATS-001 | Provider detection, board setup and connection testing | [src/admin/ats/BoardWorkspace.tsx](../src/admin/ats/BoardWorkspace.tsx) | [server/ats/service.ts](../server/ats/service.ts) · createBoardServices | public.company_boards | [tests/ats.spec.ts](../tests/ats.spec.ts) |
| ATS-002 | Greenhouse extraction | [src/admin/ats/ExtractionDialog.tsx](../src/admin/ats/ExtractionDialog.tsx) | [server/ats/extraction/engine.ts](../server/ats/extraction/engine.ts) · extractJobs | public.company_boards | [tests/extraction.spec.ts](../tests/extraction.spec.ts) |
| ATS-003 | Lever Global/EU and Ashby adapters | [src/admin/ats/ExtractionDialog.tsx](../src/admin/ats/ExtractionDialog.tsx) | [server/ats/extraction/lever.ts](../server/ats/extraction/lever.ts) · lever | public.company_boards | [tests/providers.spec.ts](../tests/providers.spec.ts) |
| NRM-001 | Deterministic normalization and versioned rules | [src/admin/normalization/NormalizationPage.tsx](../src/admin/normalization/NormalizationPage.tsx) | [server/normalization/engine.ts](../server/normalization/engine.ts) · Normalizer | public.normalization_rules | [tests/normalization-integration.spec.ts](../tests/normalization-integration.spec.ts) |
| JOB-001 | Transactional storage and stable-source deduplication | [src/admin/jobs/StoredJobs.tsx](../src/admin/jobs/StoredJobs.tsx) | [server/jobs/repository.ts](../server/jobs/repository.ts) · createJobRepository | public.jobs | [tests/ingestion.spec.ts](../tests/ingestion.spec.ts) |
| JOB-002 | Manual jobs, publication, overrides and closure | [src/admin/jobs/JobDetails.tsx](../src/admin/jobs/JobDetails.tsx) | [server/jobs/management.ts](../server/jobs/management.ts) · createJobManagement | public.job_overrides | [tests/job-management.spec.ts](../tests/job-management.spec.ts) |
| JOB-003 | Duplicate candidates and reversible suppression | [src/admin/jobs/DuplicateReview.tsx](../src/admin/jobs/DuplicateReview.tsx) | [server/jobs/duplicate-management.ts](../server/jobs/duplicate-management.ts) · createDuplicateManagement | public.job_duplicate_candidates | [tests/job-management.spec.ts](../tests/job-management.spec.ts) |
| SYN-001 | Company daily schedules and Sync Now | [src/admin/SynchronizationPage.tsx](../src/admin/SynchronizationPage.tsx) | [server/sync/company-schedules.ts](../server/sync/company-schedules.ts) · createCompanyScheduleRepository | public.company_sync_schedules | [tests/synchronization.spec.ts](../tests/synchronization.spec.ts) |
| SYN-002 | Durable queue, fenced attempts and worker recovery | [src/admin/SynchronizationPage.tsx](../src/admin/SynchronizationPage.tsx) | [server/sync/worker.ts](../server/sync/worker.ts) · createSyncWorker | public.sync_runs | [scripts/verify-sync.mjs](../scripts/verify-sync.mjs) |
| OPS-001 | CSV company import, mapping, confirmation and retries | [src/admin/imports/CompanyImportPage.tsx](../src/admin/imports/CompanyImportPage.tsx) | [server/imports/repository.ts](../server/imports/repository.ts) · createImportRepository | public.company_import_batches | [tests/admin-completion.spec.ts](../tests/admin-completion.spec.ts) |
| OPS-002 | Monitoring, in-app alerts, users and audit | [src/admin/AdministrationPages.tsx](../src/admin/AdministrationPages.tsx) | [server/monitoring/repository.ts](../server/monitoring/repository.ts) · createMonitoringRepository | public.operational_alerts | [tests/admin-completion.spec.ts](../tests/admin-completion.spec.ts) |
| INT-001 | Role taxonomy, skills, classification and protected corrections | [src/admin/intelligence/IntelligencePage.tsx](../src/admin/intelligence/IntelligencePage.tsx) | [server/intelligence/engine.ts](../server/intelligence/engine.ts) · classify | public.job_classifications | [tests/intelligence.spec.ts](../tests/intelligence.spec.ts) |
| CUS-001 | Customer onboarding, preferences and profile | [src/customer/OnboardingPage.tsx](../src/customer/OnboardingPage.tsx) | [server/customer/repository.ts](../server/customer/repository.ts) · createCustomerRepository | public.customer_profiles | [tests/customer.spec.ts](../tests/customer.spec.ts) |
| SRC-001 | Guest search, filters, suggestions and recent jobs | [src/customer/ExplorePage.tsx](../src/customer/ExplorePage.tsx) | [server/customer/search.ts](../server/customer/search.ts) · searchPublicJobs | public.job_effective_values | [tests/customer-discovery.spec.ts](../tests/customer-discovery.spec.ts) |
| MAT-001 | Deterministic personalized recommendations | [src/customer/CustomerHomePage.tsx](../src/customer/CustomerHomePage.tsx) | [server/customer/matching.ts](../server/customer/matching.ts) · getPersonalizedRecommendations | public.customer_job_preferences | [tests/customer-discovery.spec.ts](../tests/customer-discovery.spec.ts) |
| CUS-002 | Public job detail and employer application links | [src/customer/JobDetailPage.tsx](../src/customer/JobDetailPage.tsx) | [server/customer/job-detail.ts](../server/customer/job-detail.ts) · getPublicJobDetail | public.job_application_clicks | [tests/customer-completion.spec.ts](../tests/customer-completion.spec.ts) |
| CUS-003 | Company directory and company profiles | [src/customer/CompaniesPages.tsx](../src/customer/CompaniesPages.tsx) | [server/customer/companies-directory.ts](../server/customer/companies-directory.ts) · listPublicCompanies | public.companies | [tests/customer-completion.spec.ts](../tests/customer-completion.spec.ts) |
| CUS-004 | Customer reports and administrator review | [src/admin/jobs/JobReports.tsx](../src/admin/jobs/JobReports.tsx) | [server/jobs/management-reports.ts](../server/jobs/management-reports.ts) · createJobReportsAdmin | public.job_reports | [tests/customer-completion.spec.ts](../tests/customer-completion.spec.ts) |
| SEO-001 | Server-rendered job/company metadata, canonical URLs and sitemap | [src/customer/JobDetailPage.tsx](../src/customer/JobDetailPage.tsx) | [server/customer/seo.ts](../server/customer/seo.ts) · renderPublicSeoHtmlResponse | public.jobs | [tests/customer-completion.spec.ts](../tests/customer-completion.spec.ts) |
| DS-001 | Shared theme and accessible locally owned UI | [src/DesignSystem.tsx](../src/DesignSystem.tsx) | [scripts/check-design-tokens.mjs](../scripts/check-design-tokens.mjs) · auditStylesheet | None | [tests/design-system.spec.ts](../tests/design-system.spec.ts) |

## Repository tree

```text
.gitignore
.prettierrc.json
ADMIN_USER_GUIDE.md
AGENTS.md
ARCHITECTURE.md
ATS_INTEGRATIONS.md
ATS_PROVIDER_MAPPING.md
BACKGROUND_WORKERS.md
BULK_COMPANY_IMPORT.md
CHANGELOG.md
CLAUDE.md
CUSTOMER_API_CONTRACTS.md
CUSTOMER_APPLICATION_ARCHITECTURE.md
CUSTOMER_DESIGN_SYSTEM.md
CUSTOMER_ONBOARDING.md
CUSTOMER_PREFERENCES_SCHEMA.md
CUSTOMER_USER_FLOW.md
DATABASE_INDEXES.md
DATABASE_SCHEMA.md
DEDUPLICATION_RULES.md
DEPLOYMENT.md
DESIGN_SYSTEM.md
JOB_DATA_SCHEMA.md
JOB_INGESTION.md
JOB_LIFECYCLE_RULES.md
JOB_MANAGEMENT.md
JOB_MATCHING_RULES.md
JOB_OVERRIDE_RULES.md
JOB_PUBLICATION_RULES.md
JOB_SEARCH_ARCHITECTURE.md
MONITORING_ARCHITECTURE.md
NORMALIZATION_RULES.md
OPERATIONAL_ALERTS.md
PROJECT_PLAN.md
QA_REPORT_DESIGN_SYSTEM.md
QUEUE_CONFIGURATION.md
README.md
SEARCH_RANKING_RULES.md
SECURITY.md
SYNCHRONIZATION_ARCHITECTURE.md
TASKS.md
TASK_TRACKER.md
components.json
database/legacy/20261129070122_profiles.sql
database/migrations/20261129140113_better_auth.sql
database/migrations/20261129150000_admin_security.sql
database/migrations/20261129160000_companies.sql
database/migrations/20261129170000_company_boards.sql
database/migrations/20261130010000_extraction_activity.sql
database/migrations/20261130020000_normalization.sql
database/migrations/20261130030000_job_ingestion.sql
database/migrations/20261130040000_job_management.sql
database/migrations/20261201010000_ats_provider_extraction.sql
database/migrations/20261201020000_synchronization.sql
database/migrations/20261201030000_synchronization_controls.sql
database/migrations/20261201040000_synchronization_worker_lock.sql
database/migrations/20261202010000_admin_completion.sql
database/migrations/20261202020000_admin_audit_sync.sql
database/migrations/20261204010000_company_daily_schedules.sql
database/migrations/20261204020000_company_only_scheduling.sql
database/migrations/20261204030000_company_default_schedule.sql
database/migrations/20261205010000_job_intelligence.sql
database/migrations/20261205020000_customer_foundation.sql
database/migrations/20261205030000_customer_search.sql
database/migrations/20261205040000_customer_search_perf.sql
database/migrations/20261206010000_customer_completion.sql
database/migrations/20261209010000_ats_providers_expansion.sql
database/migrations/20261209020000_role_import_policy.sql
database/migrations/20261209030000_job_24h_retention.sql
database/migrations/20261209040000_remove_saved_jobs.sql
database/migrations/20261210010000_sap_career_sources.sql
database/migrations/20261210020000_ashby_board_identifiers.sql
database/migrations/20261210030000_fixed_daily_24h_window.sql
database/migrations/20261210040000_oracle_hexaware.sql
database/migrations/20261210050000_capgemini_country_sources.sql
database/migrations/20261210060000_capgemini_us_country_source.sql
docs/ADMIN_E2E_TEST_REPORT.md
docs/ADMIN_FOUNDATION.md
docs/ADMIN_SECURITY.md
docs/ATS_CONFIGURATION.md
docs/BUG_REPORT.md
docs/COMPANY_MANAGEMENT.md
docs/CUSTOMER_APPLICATION_READINESS.md
docs/DESIGN_SYSTEM.md
docs/FINAL_ADMIN_QA_REPORT.md
docs/GREENHOUSE_EXTRACTION.md
docs/JOB_DATA_SCHEMA.md
docs/LIVE_ATS_API_VERIFICATION.md
docs/NORMALIZATION_RULES.md
docs/PERFORMANCE_TEST_REPORT.md
docs/PRD_TRACEABILITY_MATRIX.md
docs/QA_REPORT_CUSTOMER_STEP_13.md
docs/QA_REPORT_PHASE_10.md
docs/QA_REPORT_PHASE_11.md
docs/QA_REPORT_PHASE_12.md
docs/QA_REPORT_PHASE_13.md
docs/QA_REPORT_PHASE_14.md
docs/QA_REPORT_PHASE_1_3.md
docs/QA_REPORT_PHASE_4_6.md
docs/QA_REPORT_PHASE_8.md
docs/QA_REPORT_PHASE_9.md
docs/QA_TEST_CASES_STEPS_1_12.md
docs/SECURITY_TEST_REPORT.md
docs/SOURCE_TO_DATABASE_RECONCILIATION.md
docs/STEP_11_STATUS_AUDIT.md
docs/STEP_13_IMPLEMENTATION.md
docs/STEP_13_REQUIREMENTS_AUDIT.md
docs/STEP_16_INITIAL_AUDIT.md
docs/STEP_7_IMPLEMENTATION.md
docs/THIRD_PARTY_NOTICES.md
eslint.config.js
index.html
package-lock.json
package.json
playwright.config.ts
playwright.final-admin.config.ts
public/_headers
public/apple-touch-icon.png
public/favicon.svg
public/logo.png
public/og.png
public/robots.txt
scripts/admin-role.mjs
scripts/benchmark-normalization.mjs
scripts/check-admin-ui.mjs
scripts/check-design-tokens.d.mts
scripts/check-design-tokens.mjs
scripts/check-postgres-independence.mjs
scripts/dev.mjs
scripts/final-qa-baselines.mjs
scripts/final-qa-development.mjs
scripts/final-qa-evidence-scan.mjs
scripts/final-qa-load.mjs
scripts/final-qa-reconciliation.mjs
scripts/final-qa-restart.mjs
scripts/final-qa-retest-captures.mjs
scripts/final-qa-screens.mjs
scripts/final-qa-source-samples.mjs
scripts/local-mail.mjs
scripts/migrate.mjs
scripts/prepare-final-admin-clean.mjs
scripts/prepare-final-admin-qa.mjs
scripts/provision-final-admin-qa.mjs
scripts/provision-runtime-logins.mjs
scripts/qa-ats.mjs
scripts/qa-command.mjs
scripts/qa-live-fetch.mjs
scripts/qa-live-worker.mjs
scripts/qa-persistence.mjs
scripts/report-final-admin-qa.mjs
scripts/sanitize-final-qa-trace.mjs
scripts/seed-intelligence.mjs
scripts/start-web.mjs
scripts/step16-regression.mjs
scripts/sync-crash-fixture.mjs
scripts/sync-health.mjs
scripts/sync-local.mjs
scripts/sync-worker.mjs
scripts/test-worker.mjs
scripts/verify-admin-completion.mjs
scripts/verify-customer.mjs
scripts/verify-ingestion.mjs
scripts/verify-intelligence.mjs
scripts/verify-job-management.mjs
scripts/verify-management-upgrade.mjs
scripts/verify-production-runtime.mjs
scripts/verify-providers.mjs
scripts/verify-step14-search.mjs
scripts/verify-step15-completion.mjs
scripts/verify-sync-edges.mjs
scripts/verify-sync.mjs
scripts/web-health.mjs
server/admin/repository.ts
server/admin/service.ts
server/ats/career-discovery.ts
server/ats/extraction/ashby.ts
server/ats/extraction/bamboohr.ts
server/ats/extraction/capgemini.ts
server/ats/extraction/engine.ts
server/ats/extraction/greenhouse.ts
server/ats/extraction/lever.ts
server/ats/extraction/mapping.ts
server/ats/extraction/oracle.ts
server/ats/extraction/preview.ts
server/ats/extraction/recruitee.ts
server/ats/extraction/service.ts
server/ats/extraction/smartrecruiters.ts
server/ats/extraction/successfactors.ts
server/ats/extraction/teamtailor.ts
server/ats/extraction/types.ts
server/ats/extraction/workable.ts
server/ats/http.ts
server/ats/provider-slots.ts
server/ats/receipt.ts
server/ats/repository.ts
server/ats/sap-search.ts
server/ats/service.ts
server/ats/tester.ts
server/auth.ts
server/authorization.ts
server/companies.ts
server/companies/repository.ts
server/customer/cache.ts
server/customer/companies-directory.ts
server/customer/eligibility.ts
server/customer/job-detail.ts
server/customer/matching.ts
server/customer/public-service.ts
server/customer/repository.ts
server/customer/search.ts
server/customer/seo.ts
server/customer/service.ts
server/imports/csv.ts
server/imports/repository.ts
server/imports/worker.ts
server/input.ts
server/intelligence/csv.ts
server/intelligence/engine.ts
server/intelligence/matching.ts
server/intelligence/merge.ts
server/intelligence/repository.ts
server/intelligence/seed-db.ts
server/intelligence/seeds.ts
server/intelligence/service.ts
server/intelligence/worker.ts
server/jobs/admission.ts
server/jobs/content.ts
server/jobs/duplicate-management.ts
server/jobs/effective.ts
server/jobs/management-queries.ts
server/jobs/management-reports.ts
server/jobs/management-service.ts
server/jobs/management-validation.ts
server/jobs/management.ts
server/jobs/queries.ts
server/jobs/repository.ts
server/jobs/runs.ts
server/jobs/service.ts
server/monitoring/repository.ts
server/normalization/classification.ts
server/normalization/description.ts
server/normalization/employment.ts
server/normalization/engine.ts
server/normalization/locations.ts
server/normalization/quality.ts
server/normalization/repository.ts
server/normalization/rules.ts
server/normalization/seed-db.ts
server/normalization/seeds.ts
server/normalization/service.ts
server/normalization/temporary.ts
server/normalization/values.ts
server/pg-client.ts
server/runtime-config.mjs
server/security.ts
server/sync/company-schedules.ts
server/sync/repository.ts
server/sync/service.ts
server/sync/worker.ts
server/web-runtime.mjs
server/worker.ts
src/App.tsx
src/DesignSystem.tsx
src/admin/AdminApp.tsx
src/admin/AdminLayout.tsx
src/admin/AdminLogin.tsx
src/admin/AdministrationPages.tsx
src/admin/Dashboard.tsx
src/admin/SettingsPage.tsx
src/admin/SynchronizationPage.tsx
src/admin/admin.css
src/admin/ats/BoardForm.tsx
src/admin/ats/BoardWorkspace.tsx
src/admin/ats/ExtractionDialog.tsx
src/admin/ats/ats.css
src/admin/companies/CompanyBulkActions.tsx
src/admin/companies/CompanyDetails.tsx
src/admin/companies/CompanyFilters.tsx
src/admin/companies/CompanyForm.tsx
src/admin/companies/CompanyList.tsx
src/admin/companies/CompanyScheduleFields.tsx
src/admin/companies/CompanySyncSettings.tsx
src/admin/companies/api.ts
src/admin/companies/companies.css
src/admin/companies/components.tsx
src/admin/components/AdminAccountMenu.tsx
src/admin/components/AdminHeader.tsx
src/admin/components/AdminNavigation.tsx
src/admin/components/AdminSidebar.tsx
src/admin/components/FeedbackNotice.tsx
src/admin/components/FilterDrawer.tsx
src/admin/components/InfoTip.tsx
src/admin/components/Page.tsx
src/admin/components/RecordDetails.tsx
src/admin/components/RowActions.tsx
src/admin/components/useConfirmDialog.tsx
src/admin/desktop.css
src/admin/imports/CompanyImportPage.tsx
src/admin/intelligence/IntelligencePage.tsx
src/admin/intelligence/JobIntelligenceSummary.tsx
src/admin/intelligence/intelligence.css
src/admin/jobs/DuplicateReview.tsx
src/admin/jobs/Ingestion.tsx
src/admin/jobs/JobControls.tsx
src/admin/jobs/JobDetails.tsx
src/admin/jobs/JobFilters.tsx
src/admin/jobs/JobForm.tsx
src/admin/jobs/JobList.tsx
src/admin/jobs/JobReports.tsx
src/admin/jobs/StoredJobs.tsx
src/admin/jobs/jobs.css
src/admin/navigation.ts
src/admin/normalization/NormalizationPage.tsx
src/admin/normalization/NormalizedPreview.tsx
src/admin/normalization/normalization.css
src/admin/normalization/review.ts
src/admin/session.ts
src/admin/synchronization.css
src/auth.tsx
src/components/auth/AuthCard.tsx
src/components/auth/PasswordInput.tsx
src/components/auth/auth-card.css
src/components/customer/CompanyCard.tsx
src/components/customer/ConfirmationDialog.tsx
src/components/customer/Controls.tsx
src/components/customer/CustomerNavigation.tsx
src/components/customer/Feedback.tsx
src/components/customer/Formatting.tsx
src/components/customer/JobCard.tsx
src/components/customer/JobDetailsContext.ts
src/components/customer/OnboardingControls.tsx
src/components/customer/PageHeader.tsx
src/components/ui/alert-dialog.tsx
src/components/ui/alert.tsx
src/components/ui/avatar.tsx
src/components/ui/badge.tsx
src/components/ui/breadcrumb.tsx
src/components/ui/button.tsx
src/components/ui/card.tsx
src/components/ui/checkbox.tsx
src/components/ui/choice-card.tsx
src/components/ui/collapsible.tsx
src/components/ui/dialog.tsx
src/components/ui/dropdown-menu.tsx
src/components/ui/empty.tsx
src/components/ui/input.tsx
src/components/ui/label.tsx
src/components/ui/popover.tsx
src/components/ui/radio-group.tsx
src/components/ui/search-field.tsx
src/components/ui/select-field.tsx
src/components/ui/select.tsx
src/components/ui/separator.tsx
src/components/ui/sheet.tsx
src/components/ui/sidebar.tsx
src/components/ui/skeleton.tsx
src/components/ui/switch.tsx
src/components/ui/table.tsx
src/components/ui/tabs.tsx
src/components/ui/textarea.tsx
src/components/ui/tooltip.tsx
src/customer/CompaniesPages.tsx
src/customer/CustomerApp.tsx
src/customer/CustomerHomePage.tsx
src/customer/ExplorePage.tsx
src/customer/FoundationPages.tsx
src/customer/JobDetailPage.tsx
src/customer/JobDetailsOverlay.tsx
src/customer/LegalPages.tsx
src/customer/OnboardingPage.tsx
src/customer/ProfilePages.tsx
src/hooks/use-mobile.ts
src/lib/auth-client.ts
src/lib/customer/api.ts
src/lib/customer/discovery.ts
src/lib/customer/seo.ts
src/lib/customer/session.tsx
src/lib/utils.ts
src/main.tsx
src/shared/admin.ts
src/shared/ats.ts
src/shared/companies.ts
src/shared/customer-completion.ts
src/shared/customer.ts
src/shared/extraction.ts
src/shared/imports.ts
src/shared/intelligence.ts
src/shared/job-management.ts
src/shared/jobs-discovery.ts
src/shared/jobs.ts
src/shared/normalization.ts
src/shared/oracle-careers.ts
src/shared/sap-boards.ts
src/shared/sync.ts
src/styles.css
src/theme.css
tests/admin-completion.spec.ts
tests/admin-foundation.spec.ts
tests/admin.spec.ts
tests/ats.spec.ts
tests/auth-design.spec.ts
tests/auth.spec.ts
tests/career-sources.spec.ts
tests/companies.spec.ts
tests/customer-completion.spec.ts
tests/customer-discovery.spec.ts
tests/customer.spec.ts
tests/design-system.spec.ts
tests/desktop-admin.spec.ts
tests/extraction.spec.ts
tests/fixtures/intelligence-labels.ts
tests/fixtures/providers.ts
tests/helpers/select.ts
tests/ingestion.spec.ts
tests/intelligence.spec.ts
tests/job-management.spec.ts
tests/normalization-integration.spec.ts
tests/normalization.spec.ts
tests/project.spec.ts
tests/providers.spec.ts
tests/qa-env.ts
tests/qa-phase-4-6.spec.ts
tests/qa-security.spec.ts
tests/synchronization.spec.ts
tsconfig.json
tsconfig.tsbuildinfo
vite.config.ts
wrangler.jsonc
```

## Source module reference

Each entry includes exact signatures, exports, direct imports, callers and literal database/API references. Arrow functions are included; SQL function bodies live in the database reference. For dynamic queries, follow the actual source rather than treating a literal inventory as exhaustive.

- [playwright.config.ts](CODEBASE/playwright.config.ts.md)
- [playwright.final-admin.config.ts](CODEBASE/playwright.final-admin.config.ts.md)
- [scripts/admin-role.mjs](CODEBASE/scripts--admin-role.mjs.md)
- [scripts/benchmark-normalization.mjs](CODEBASE/scripts--benchmark-normalization.mjs.md)
- [scripts/check-admin-ui.mjs](CODEBASE/scripts--check-admin-ui.mjs.md)
- [scripts/check-design-tokens.mjs](CODEBASE/scripts--check-design-tokens.mjs.md)
- [scripts/check-postgres-independence.mjs](CODEBASE/scripts--check-postgres-independence.mjs.md)
- [scripts/dev.mjs](CODEBASE/scripts--dev.mjs.md)
- [scripts/final-qa-baselines.mjs](CODEBASE/scripts--final-qa-baselines.mjs.md)
- [scripts/final-qa-development.mjs](CODEBASE/scripts--final-qa-development.mjs.md)
- [scripts/final-qa-evidence-scan.mjs](CODEBASE/scripts--final-qa-evidence-scan.mjs.md)
- [scripts/final-qa-load.mjs](CODEBASE/scripts--final-qa-load.mjs.md)
- [scripts/final-qa-reconciliation.mjs](CODEBASE/scripts--final-qa-reconciliation.mjs.md)
- [scripts/final-qa-restart.mjs](CODEBASE/scripts--final-qa-restart.mjs.md)
- [scripts/final-qa-retest-captures.mjs](CODEBASE/scripts--final-qa-retest-captures.mjs.md)
- [scripts/final-qa-screens.mjs](CODEBASE/scripts--final-qa-screens.mjs.md)
- [scripts/final-qa-source-samples.mjs](CODEBASE/scripts--final-qa-source-samples.mjs.md)
- [scripts/local-mail.mjs](CODEBASE/scripts--local-mail.mjs.md)
- [scripts/migrate.mjs](CODEBASE/scripts--migrate.mjs.md)
- [scripts/prepare-final-admin-clean.mjs](CODEBASE/scripts--prepare-final-admin-clean.mjs.md)
- [scripts/prepare-final-admin-qa.mjs](CODEBASE/scripts--prepare-final-admin-qa.mjs.md)
- [scripts/provision-final-admin-qa.mjs](CODEBASE/scripts--provision-final-admin-qa.mjs.md)
- [scripts/provision-runtime-logins.mjs](CODEBASE/scripts--provision-runtime-logins.mjs.md)
- [scripts/qa-ats.mjs](CODEBASE/scripts--qa-ats.mjs.md)
- [scripts/qa-command.mjs](CODEBASE/scripts--qa-command.mjs.md)
- [scripts/qa-live-fetch.mjs](CODEBASE/scripts--qa-live-fetch.mjs.md)
- [scripts/qa-live-worker.mjs](CODEBASE/scripts--qa-live-worker.mjs.md)
- [scripts/qa-persistence.mjs](CODEBASE/scripts--qa-persistence.mjs.md)
- [scripts/report-final-admin-qa.mjs](CODEBASE/scripts--report-final-admin-qa.mjs.md)
- [scripts/sanitize-final-qa-trace.mjs](CODEBASE/scripts--sanitize-final-qa-trace.mjs.md)
- [scripts/seed-intelligence.mjs](CODEBASE/scripts--seed-intelligence.mjs.md)
- [scripts/start-web.mjs](CODEBASE/scripts--start-web.mjs.md)
- [scripts/step16-regression.mjs](CODEBASE/scripts--step16-regression.mjs.md)
- [scripts/sync-crash-fixture.mjs](CODEBASE/scripts--sync-crash-fixture.mjs.md)
- [scripts/sync-health.mjs](CODEBASE/scripts--sync-health.mjs.md)
- [scripts/sync-local.mjs](CODEBASE/scripts--sync-local.mjs.md)
- [scripts/sync-worker.mjs](CODEBASE/scripts--sync-worker.mjs.md)
- [scripts/test-worker.mjs](CODEBASE/scripts--test-worker.mjs.md)
- [scripts/verify-admin-completion.mjs](CODEBASE/scripts--verify-admin-completion.mjs.md)
- [scripts/verify-customer.mjs](CODEBASE/scripts--verify-customer.mjs.md)
- [scripts/verify-ingestion.mjs](CODEBASE/scripts--verify-ingestion.mjs.md)
- [scripts/verify-intelligence.mjs](CODEBASE/scripts--verify-intelligence.mjs.md)
- [scripts/verify-job-management.mjs](CODEBASE/scripts--verify-job-management.mjs.md)
- [scripts/verify-management-upgrade.mjs](CODEBASE/scripts--verify-management-upgrade.mjs.md)
- [scripts/verify-production-runtime.mjs](CODEBASE/scripts--verify-production-runtime.mjs.md)
- [scripts/verify-providers.mjs](CODEBASE/scripts--verify-providers.mjs.md)
- [scripts/verify-step14-search.mjs](CODEBASE/scripts--verify-step14-search.mjs.md)
- [scripts/verify-step15-completion.mjs](CODEBASE/scripts--verify-step15-completion.mjs.md)
- [scripts/verify-sync-edges.mjs](CODEBASE/scripts--verify-sync-edges.mjs.md)
- [scripts/verify-sync.mjs](CODEBASE/scripts--verify-sync.mjs.md)
- [scripts/web-health.mjs](CODEBASE/scripts--web-health.mjs.md)
- [server/admin/repository.ts](CODEBASE/server--admin--repository.ts.md)
- [server/admin/service.ts](CODEBASE/server--admin--service.ts.md)
- [server/ats/career-discovery.ts](CODEBASE/server--ats--career-discovery.ts.md)
- [server/ats/extraction/ashby.ts](CODEBASE/server--ats--extraction--ashby.ts.md)
- [server/ats/extraction/bamboohr.ts](CODEBASE/server--ats--extraction--bamboohr.ts.md)
- [server/ats/extraction/capgemini.ts](CODEBASE/server--ats--extraction--capgemini.ts.md)
- [server/ats/extraction/engine.ts](CODEBASE/server--ats--extraction--engine.ts.md)
- [server/ats/extraction/greenhouse.ts](CODEBASE/server--ats--extraction--greenhouse.ts.md)
- [server/ats/extraction/lever.ts](CODEBASE/server--ats--extraction--lever.ts.md)
- [server/ats/extraction/mapping.ts](CODEBASE/server--ats--extraction--mapping.ts.md)
- [server/ats/extraction/oracle.ts](CODEBASE/server--ats--extraction--oracle.ts.md)
- [server/ats/extraction/preview.ts](CODEBASE/server--ats--extraction--preview.ts.md)
- [server/ats/extraction/recruitee.ts](CODEBASE/server--ats--extraction--recruitee.ts.md)
- [server/ats/extraction/service.ts](CODEBASE/server--ats--extraction--service.ts.md)
- [server/ats/extraction/smartrecruiters.ts](CODEBASE/server--ats--extraction--smartrecruiters.ts.md)
- [server/ats/extraction/successfactors.ts](CODEBASE/server--ats--extraction--successfactors.ts.md)
- [server/ats/extraction/teamtailor.ts](CODEBASE/server--ats--extraction--teamtailor.ts.md)
- [server/ats/extraction/types.ts](CODEBASE/server--ats--extraction--types.ts.md)
- [server/ats/extraction/workable.ts](CODEBASE/server--ats--extraction--workable.ts.md)
- [server/ats/http.ts](CODEBASE/server--ats--http.ts.md)
- [server/ats/provider-slots.ts](CODEBASE/server--ats--provider-slots.ts.md)
- [server/ats/receipt.ts](CODEBASE/server--ats--receipt.ts.md)
- [server/ats/repository.ts](CODEBASE/server--ats--repository.ts.md)
- [server/ats/sap-search.ts](CODEBASE/server--ats--sap-search.ts.md)
- [server/ats/service.ts](CODEBASE/server--ats--service.ts.md)
- [server/ats/tester.ts](CODEBASE/server--ats--tester.ts.md)
- [server/auth.ts](CODEBASE/server--auth.ts.md)
- [server/authorization.ts](CODEBASE/server--authorization.ts.md)
- [server/companies/repository.ts](CODEBASE/server--companies--repository.ts.md)
- [server/companies.ts](CODEBASE/server--companies.ts.md)
- [server/customer/cache.ts](CODEBASE/server--customer--cache.ts.md)
- [server/customer/companies-directory.ts](CODEBASE/server--customer--companies-directory.ts.md)
- [server/customer/eligibility.ts](CODEBASE/server--customer--eligibility.ts.md)
- [server/customer/job-detail.ts](CODEBASE/server--customer--job-detail.ts.md)
- [server/customer/matching.ts](CODEBASE/server--customer--matching.ts.md)
- [server/customer/public-service.ts](CODEBASE/server--customer--public-service.ts.md)
- [server/customer/repository.ts](CODEBASE/server--customer--repository.ts.md)
- [server/customer/search.ts](CODEBASE/server--customer--search.ts.md)
- [server/customer/seo.ts](CODEBASE/server--customer--seo.ts.md)
- [server/customer/service.ts](CODEBASE/server--customer--service.ts.md)
- [server/imports/csv.ts](CODEBASE/server--imports--csv.ts.md)
- [server/imports/repository.ts](CODEBASE/server--imports--repository.ts.md)
- [server/imports/worker.ts](CODEBASE/server--imports--worker.ts.md)
- [server/input.ts](CODEBASE/server--input.ts.md)
- [server/intelligence/csv.ts](CODEBASE/server--intelligence--csv.ts.md)
- [server/intelligence/engine.ts](CODEBASE/server--intelligence--engine.ts.md)
- [server/intelligence/matching.ts](CODEBASE/server--intelligence--matching.ts.md)
- [server/intelligence/merge.ts](CODEBASE/server--intelligence--merge.ts.md)
- [server/intelligence/repository.ts](CODEBASE/server--intelligence--repository.ts.md)
- [server/intelligence/seed-db.ts](CODEBASE/server--intelligence--seed-db.ts.md)
- [server/intelligence/seeds.ts](CODEBASE/server--intelligence--seeds.ts.md)
- [server/intelligence/service.ts](CODEBASE/server--intelligence--service.ts.md)
- [server/intelligence/worker.ts](CODEBASE/server--intelligence--worker.ts.md)
- [server/jobs/admission.ts](CODEBASE/server--jobs--admission.ts.md)
- [server/jobs/content.ts](CODEBASE/server--jobs--content.ts.md)
- [server/jobs/duplicate-management.ts](CODEBASE/server--jobs--duplicate-management.ts.md)
- [server/jobs/effective.ts](CODEBASE/server--jobs--effective.ts.md)
- [server/jobs/management-queries.ts](CODEBASE/server--jobs--management-queries.ts.md)
- [server/jobs/management-reports.ts](CODEBASE/server--jobs--management-reports.ts.md)
- [server/jobs/management-service.ts](CODEBASE/server--jobs--management-service.ts.md)
- [server/jobs/management-validation.ts](CODEBASE/server--jobs--management-validation.ts.md)
- [server/jobs/management.ts](CODEBASE/server--jobs--management.ts.md)
- [server/jobs/queries.ts](CODEBASE/server--jobs--queries.ts.md)
- [server/jobs/repository.ts](CODEBASE/server--jobs--repository.ts.md)
- [server/jobs/runs.ts](CODEBASE/server--jobs--runs.ts.md)
- [server/jobs/service.ts](CODEBASE/server--jobs--service.ts.md)
- [server/monitoring/repository.ts](CODEBASE/server--monitoring--repository.ts.md)
- [server/normalization/classification.ts](CODEBASE/server--normalization--classification.ts.md)
- [server/normalization/description.ts](CODEBASE/server--normalization--description.ts.md)
- [server/normalization/employment.ts](CODEBASE/server--normalization--employment.ts.md)
- [server/normalization/engine.ts](CODEBASE/server--normalization--engine.ts.md)
- [server/normalization/locations.ts](CODEBASE/server--normalization--locations.ts.md)
- [server/normalization/quality.ts](CODEBASE/server--normalization--quality.ts.md)
- [server/normalization/repository.ts](CODEBASE/server--normalization--repository.ts.md)
- [server/normalization/rules.ts](CODEBASE/server--normalization--rules.ts.md)
- [server/normalization/seed-db.ts](CODEBASE/server--normalization--seed-db.ts.md)
- [server/normalization/seeds.ts](CODEBASE/server--normalization--seeds.ts.md)
- [server/normalization/service.ts](CODEBASE/server--normalization--service.ts.md)
- [server/normalization/temporary.ts](CODEBASE/server--normalization--temporary.ts.md)
- [server/normalization/values.ts](CODEBASE/server--normalization--values.ts.md)
- [server/pg-client.ts](CODEBASE/server--pg-client.ts.md)
- [server/runtime-config.mjs](CODEBASE/server--runtime-config.mjs.md)
- [server/security.ts](CODEBASE/server--security.ts.md)
- [server/sync/company-schedules.ts](CODEBASE/server--sync--company-schedules.ts.md)
- [server/sync/repository.ts](CODEBASE/server--sync--repository.ts.md)
- [server/sync/service.ts](CODEBASE/server--sync--service.ts.md)
- [server/sync/worker.ts](CODEBASE/server--sync--worker.ts.md)
- [server/web-runtime.mjs](CODEBASE/server--web-runtime.mjs.md)
- [server/worker.ts](CODEBASE/server--worker.ts.md)
- [src/admin/AdminApp.tsx](CODEBASE/src--admin--AdminApp.tsx.md)
- [src/admin/AdministrationPages.tsx](CODEBASE/src--admin--AdministrationPages.tsx.md)
- [src/admin/AdminLayout.tsx](CODEBASE/src--admin--AdminLayout.tsx.md)
- [src/admin/AdminLogin.tsx](CODEBASE/src--admin--AdminLogin.tsx.md)
- [src/admin/ats/BoardForm.tsx](CODEBASE/src--admin--ats--BoardForm.tsx.md)
- [src/admin/ats/BoardWorkspace.tsx](CODEBASE/src--admin--ats--BoardWorkspace.tsx.md)
- [src/admin/ats/ExtractionDialog.tsx](CODEBASE/src--admin--ats--ExtractionDialog.tsx.md)
- [src/admin/companies/api.ts](CODEBASE/src--admin--companies--api.ts.md)
- [src/admin/companies/CompanyBulkActions.tsx](CODEBASE/src--admin--companies--CompanyBulkActions.tsx.md)
- [src/admin/companies/CompanyDetails.tsx](CODEBASE/src--admin--companies--CompanyDetails.tsx.md)
- [src/admin/companies/CompanyFilters.tsx](CODEBASE/src--admin--companies--CompanyFilters.tsx.md)
- [src/admin/companies/CompanyForm.tsx](CODEBASE/src--admin--companies--CompanyForm.tsx.md)
- [src/admin/companies/CompanyList.tsx](CODEBASE/src--admin--companies--CompanyList.tsx.md)
- [src/admin/companies/CompanyScheduleFields.tsx](CODEBASE/src--admin--companies--CompanyScheduleFields.tsx.md)
- [src/admin/companies/CompanySyncSettings.tsx](CODEBASE/src--admin--companies--CompanySyncSettings.tsx.md)
- [src/admin/companies/components.tsx](CODEBASE/src--admin--companies--components.tsx.md)
- [src/admin/components/AdminAccountMenu.tsx](CODEBASE/src--admin--components--AdminAccountMenu.tsx.md)
- [src/admin/components/AdminHeader.tsx](CODEBASE/src--admin--components--AdminHeader.tsx.md)
- [src/admin/components/AdminNavigation.tsx](CODEBASE/src--admin--components--AdminNavigation.tsx.md)
- [src/admin/components/AdminSidebar.tsx](CODEBASE/src--admin--components--AdminSidebar.tsx.md)
- [src/admin/components/FeedbackNotice.tsx](CODEBASE/src--admin--components--FeedbackNotice.tsx.md)
- [src/admin/components/FilterDrawer.tsx](CODEBASE/src--admin--components--FilterDrawer.tsx.md)
- [src/admin/components/InfoTip.tsx](CODEBASE/src--admin--components--InfoTip.tsx.md)
- [src/admin/components/Page.tsx](CODEBASE/src--admin--components--Page.tsx.md)
- [src/admin/components/RecordDetails.tsx](CODEBASE/src--admin--components--RecordDetails.tsx.md)
- [src/admin/components/RowActions.tsx](CODEBASE/src--admin--components--RowActions.tsx.md)
- [src/admin/components/useConfirmDialog.tsx](CODEBASE/src--admin--components--useConfirmDialog.tsx.md)
- [src/admin/Dashboard.tsx](CODEBASE/src--admin--Dashboard.tsx.md)
- [src/admin/imports/CompanyImportPage.tsx](CODEBASE/src--admin--imports--CompanyImportPage.tsx.md)
- [src/admin/intelligence/IntelligencePage.tsx](CODEBASE/src--admin--intelligence--IntelligencePage.tsx.md)
- [src/admin/intelligence/JobIntelligenceSummary.tsx](CODEBASE/src--admin--intelligence--JobIntelligenceSummary.tsx.md)
- [src/admin/jobs/DuplicateReview.tsx](CODEBASE/src--admin--jobs--DuplicateReview.tsx.md)
- [src/admin/jobs/Ingestion.tsx](CODEBASE/src--admin--jobs--Ingestion.tsx.md)
- [src/admin/jobs/JobControls.tsx](CODEBASE/src--admin--jobs--JobControls.tsx.md)
- [src/admin/jobs/JobDetails.tsx](CODEBASE/src--admin--jobs--JobDetails.tsx.md)
- [src/admin/jobs/JobFilters.tsx](CODEBASE/src--admin--jobs--JobFilters.tsx.md)
- [src/admin/jobs/JobForm.tsx](CODEBASE/src--admin--jobs--JobForm.tsx.md)
- [src/admin/jobs/JobList.tsx](CODEBASE/src--admin--jobs--JobList.tsx.md)
- [src/admin/jobs/JobReports.tsx](CODEBASE/src--admin--jobs--JobReports.tsx.md)
- [src/admin/jobs/StoredJobs.tsx](CODEBASE/src--admin--jobs--StoredJobs.tsx.md)
- [src/admin/navigation.ts](CODEBASE/src--admin--navigation.ts.md)
- [src/admin/normalization/NormalizationPage.tsx](CODEBASE/src--admin--normalization--NormalizationPage.tsx.md)
- [src/admin/normalization/NormalizedPreview.tsx](CODEBASE/src--admin--normalization--NormalizedPreview.tsx.md)
- [src/admin/normalization/review.ts](CODEBASE/src--admin--normalization--review.ts.md)
- [src/admin/session.ts](CODEBASE/src--admin--session.ts.md)
- [src/admin/SettingsPage.tsx](CODEBASE/src--admin--SettingsPage.tsx.md)
- [src/admin/SynchronizationPage.tsx](CODEBASE/src--admin--SynchronizationPage.tsx.md)
- [src/App.tsx](CODEBASE/src--App.tsx.md)
- [src/auth.tsx](CODEBASE/src--auth.tsx.md)
- [src/components/auth/AuthCard.tsx](CODEBASE/src--components--auth--AuthCard.tsx.md)
- [src/components/auth/PasswordInput.tsx](CODEBASE/src--components--auth--PasswordInput.tsx.md)
- [src/components/customer/CompanyCard.tsx](CODEBASE/src--components--customer--CompanyCard.tsx.md)
- [src/components/customer/ConfirmationDialog.tsx](CODEBASE/src--components--customer--ConfirmationDialog.tsx.md)
- [src/components/customer/Controls.tsx](CODEBASE/src--components--customer--Controls.tsx.md)
- [src/components/customer/CustomerNavigation.tsx](CODEBASE/src--components--customer--CustomerNavigation.tsx.md)
- [src/components/customer/Feedback.tsx](CODEBASE/src--components--customer--Feedback.tsx.md)
- [src/components/customer/Formatting.tsx](CODEBASE/src--components--customer--Formatting.tsx.md)
- [src/components/customer/JobCard.tsx](CODEBASE/src--components--customer--JobCard.tsx.md)
- [src/components/customer/JobDetailsContext.ts](CODEBASE/src--components--customer--JobDetailsContext.ts.md)
- [src/components/customer/OnboardingControls.tsx](CODEBASE/src--components--customer--OnboardingControls.tsx.md)
- [src/components/customer/PageHeader.tsx](CODEBASE/src--components--customer--PageHeader.tsx.md)
- [src/components/ui/alert-dialog.tsx](CODEBASE/src--components--ui--alert-dialog.tsx.md)
- [src/components/ui/alert.tsx](CODEBASE/src--components--ui--alert.tsx.md)
- [src/components/ui/avatar.tsx](CODEBASE/src--components--ui--avatar.tsx.md)
- [src/components/ui/badge.tsx](CODEBASE/src--components--ui--badge.tsx.md)
- [src/components/ui/breadcrumb.tsx](CODEBASE/src--components--ui--breadcrumb.tsx.md)
- [src/components/ui/button.tsx](CODEBASE/src--components--ui--button.tsx.md)
- [src/components/ui/card.tsx](CODEBASE/src--components--ui--card.tsx.md)
- [src/components/ui/checkbox.tsx](CODEBASE/src--components--ui--checkbox.tsx.md)
- [src/components/ui/choice-card.tsx](CODEBASE/src--components--ui--choice-card.tsx.md)
- [src/components/ui/collapsible.tsx](CODEBASE/src--components--ui--collapsible.tsx.md)
- [src/components/ui/dialog.tsx](CODEBASE/src--components--ui--dialog.tsx.md)
- [src/components/ui/dropdown-menu.tsx](CODEBASE/src--components--ui--dropdown-menu.tsx.md)
- [src/components/ui/empty.tsx](CODEBASE/src--components--ui--empty.tsx.md)
- [src/components/ui/input.tsx](CODEBASE/src--components--ui--input.tsx.md)
- [src/components/ui/label.tsx](CODEBASE/src--components--ui--label.tsx.md)
- [src/components/ui/popover.tsx](CODEBASE/src--components--ui--popover.tsx.md)
- [src/components/ui/radio-group.tsx](CODEBASE/src--components--ui--radio-group.tsx.md)
- [src/components/ui/search-field.tsx](CODEBASE/src--components--ui--search-field.tsx.md)
- [src/components/ui/select-field.tsx](CODEBASE/src--components--ui--select-field.tsx.md)
- [src/components/ui/select.tsx](CODEBASE/src--components--ui--select.tsx.md)
- [src/components/ui/separator.tsx](CODEBASE/src--components--ui--separator.tsx.md)
- [src/components/ui/sheet.tsx](CODEBASE/src--components--ui--sheet.tsx.md)
- [src/components/ui/sidebar.tsx](CODEBASE/src--components--ui--sidebar.tsx.md)
- [src/components/ui/skeleton.tsx](CODEBASE/src--components--ui--skeleton.tsx.md)
- [src/components/ui/switch.tsx](CODEBASE/src--components--ui--switch.tsx.md)
- [src/components/ui/table.tsx](CODEBASE/src--components--ui--table.tsx.md)
- [src/components/ui/tabs.tsx](CODEBASE/src--components--ui--tabs.tsx.md)
- [src/components/ui/textarea.tsx](CODEBASE/src--components--ui--textarea.tsx.md)
- [src/components/ui/tooltip.tsx](CODEBASE/src--components--ui--tooltip.tsx.md)
- [src/customer/CompaniesPages.tsx](CODEBASE/src--customer--CompaniesPages.tsx.md)
- [src/customer/CustomerApp.tsx](CODEBASE/src--customer--CustomerApp.tsx.md)
- [src/customer/CustomerHomePage.tsx](CODEBASE/src--customer--CustomerHomePage.tsx.md)
- [src/customer/ExplorePage.tsx](CODEBASE/src--customer--ExplorePage.tsx.md)
- [src/customer/FoundationPages.tsx](CODEBASE/src--customer--FoundationPages.tsx.md)
- [src/customer/JobDetailPage.tsx](CODEBASE/src--customer--JobDetailPage.tsx.md)
- [src/customer/JobDetailsOverlay.tsx](CODEBASE/src--customer--JobDetailsOverlay.tsx.md)
- [src/customer/LegalPages.tsx](CODEBASE/src--customer--LegalPages.tsx.md)
- [src/customer/OnboardingPage.tsx](CODEBASE/src--customer--OnboardingPage.tsx.md)
- [src/customer/ProfilePages.tsx](CODEBASE/src--customer--ProfilePages.tsx.md)
- [src/DesignSystem.tsx](CODEBASE/src--DesignSystem.tsx.md)
- [src/hooks/use-mobile.ts](CODEBASE/src--hooks--use-mobile.ts.md)
- [src/lib/auth-client.ts](CODEBASE/src--lib--auth-client.ts.md)
- [src/lib/customer/api.ts](CODEBASE/src--lib--customer--api.ts.md)
- [src/lib/customer/discovery.ts](CODEBASE/src--lib--customer--discovery.ts.md)
- [src/lib/customer/seo.ts](CODEBASE/src--lib--customer--seo.ts.md)
- [src/lib/customer/session.tsx](CODEBASE/src--lib--customer--session.tsx.md)
- [src/lib/utils.ts](CODEBASE/src--lib--utils.ts.md)
- [src/main.tsx](CODEBASE/src--main.tsx.md)
- [src/shared/admin.ts](CODEBASE/src--shared--admin.ts.md)
- [src/shared/ats.ts](CODEBASE/src--shared--ats.ts.md)
- [src/shared/companies.ts](CODEBASE/src--shared--companies.ts.md)
- [src/shared/customer-completion.ts](CODEBASE/src--shared--customer-completion.ts.md)
- [src/shared/customer.ts](CODEBASE/src--shared--customer.ts.md)
- [src/shared/extraction.ts](CODEBASE/src--shared--extraction.ts.md)
- [src/shared/imports.ts](CODEBASE/src--shared--imports.ts.md)
- [src/shared/intelligence.ts](CODEBASE/src--shared--intelligence.ts.md)
- [src/shared/job-management.ts](CODEBASE/src--shared--job-management.ts.md)
- [src/shared/jobs-discovery.ts](CODEBASE/src--shared--jobs-discovery.ts.md)
- [src/shared/jobs.ts](CODEBASE/src--shared--jobs.ts.md)
- [src/shared/normalization.ts](CODEBASE/src--shared--normalization.ts.md)
- [src/shared/oracle-careers.ts](CODEBASE/src--shared--oracle-careers.ts.md)
- [src/shared/sap-boards.ts](CODEBASE/src--shared--sap-boards.ts.md)
- [src/shared/sync.ts](CODEBASE/src--shared--sync.ts.md)
- [tests/admin-completion.spec.ts](CODEBASE/tests--admin-completion.spec.ts.md)
- [tests/admin-foundation.spec.ts](CODEBASE/tests--admin-foundation.spec.ts.md)
- [tests/admin.spec.ts](CODEBASE/tests--admin.spec.ts.md)
- [tests/ats.spec.ts](CODEBASE/tests--ats.spec.ts.md)
- [tests/auth-design.spec.ts](CODEBASE/tests--auth-design.spec.ts.md)
- [tests/auth.spec.ts](CODEBASE/tests--auth.spec.ts.md)
- [tests/career-sources.spec.ts](CODEBASE/tests--career-sources.spec.ts.md)
- [tests/companies.spec.ts](CODEBASE/tests--companies.spec.ts.md)
- [tests/customer-completion.spec.ts](CODEBASE/tests--customer-completion.spec.ts.md)
- [tests/customer-discovery.spec.ts](CODEBASE/tests--customer-discovery.spec.ts.md)
- [tests/customer.spec.ts](CODEBASE/tests--customer.spec.ts.md)
- [tests/design-system.spec.ts](CODEBASE/tests--design-system.spec.ts.md)
- [tests/desktop-admin.spec.ts](CODEBASE/tests--desktop-admin.spec.ts.md)
- [tests/extraction.spec.ts](CODEBASE/tests--extraction.spec.ts.md)
- [tests/fixtures/intelligence-labels.ts](CODEBASE/tests--fixtures--intelligence-labels.ts.md)
- [tests/fixtures/providers.ts](CODEBASE/tests--fixtures--providers.ts.md)
- [tests/helpers/select.ts](CODEBASE/tests--helpers--select.ts.md)
- [tests/ingestion.spec.ts](CODEBASE/tests--ingestion.spec.ts.md)
- [tests/intelligence.spec.ts](CODEBASE/tests--intelligence.spec.ts.md)
- [tests/job-management.spec.ts](CODEBASE/tests--job-management.spec.ts.md)
- [tests/normalization-integration.spec.ts](CODEBASE/tests--normalization-integration.spec.ts.md)
- [tests/normalization.spec.ts](CODEBASE/tests--normalization.spec.ts.md)
- [tests/project.spec.ts](CODEBASE/tests--project.spec.ts.md)
- [tests/providers.spec.ts](CODEBASE/tests--providers.spec.ts.md)
- [tests/qa-env.ts](CODEBASE/tests--qa-env.ts.md)
- [tests/qa-phase-4-6.spec.ts](CODEBASE/tests--qa-phase-4-6.spec.ts.md)
- [tests/qa-security.spec.ts](CODEBASE/tests--qa-security.spec.ts.md)
- [tests/synchronization.spec.ts](CODEBASE/tests--synchronization.spec.ts.md)
- [vite.config.ts](CODEBASE/vite.config.ts.md)
