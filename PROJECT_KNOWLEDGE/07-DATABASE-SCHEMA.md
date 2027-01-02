# Actual PostgreSQL schema

Introspected from PostgreSQL 17.12 after the actual migration runner created a disposable database on 2026-12-06T04:03:50.123Z. No application rows, accounts, passwords or payload data were exported. This is the current migration result, not a hosted-production inspection.

81 tables/partitions and 1 view; 129 foreign keys. Queue partitions are generated and date-dependent. There are 21 recorded migration versions; compare the runner's list with recorded versions rather than assuming one history row per file.

[Complete ER diagram](DIAGRAMS/10-DATABASE-ER-DIAGRAM.mmd) · [Machine-readable schema](DATABASE-REFERENCE/schema.json).

## Data ownership

Source inputs and raw payloads remain private. Normalized columns and location/salary relations describe source interpretation. Active typed overrides produce effective records and indexed public projections. Customer preferences and saved jobs are ownership-restricted. Better Auth tables are not a separate Supabase Auth identity system.

A customer profile has a unique user relationship; it is not the illustrative one-user-to-many-profiles assumption. Saved jobs join users to stable jobs. Exact cardinalities follow unique/foreign-key constraints below.

| Object | Kind | RLS | Columns | Reference |
| --- | --- | --- | --- | --- |
| directapply_auth.account | table | false | 13 | [Details](DATABASE-REFERENCE/directapply_auth.account.md) |
| directapply_auth.admin_audit_events | view | false | 14 | [Details](DATABASE-REFERENCE/directapply_auth.admin_audit_events.md) |
| directapply_auth.job_source_payloads | table | true | 10 | [Details](DATABASE-REFERENCE/directapply_auth.job_source_payloads.md) |
| directapply_auth.rateLimit | table | false | 4 | [Details](DATABASE-REFERENCE/directapply_auth.rateLimit.md) |
| directapply_auth.schema_migrations | table | false | 1 | [Details](DATABASE-REFERENCE/directapply_auth.schema_migrations.md) |
| directapply_auth.security_audit_log | table | true | 16 | [Details](DATABASE-REFERENCE/directapply_auth.security_audit_log.md) |
| directapply_auth.session | table | false | 9 | [Details](DATABASE-REFERENCE/directapply_auth.session.md) |
| directapply_auth.user | table | false | 11 | [Details](DATABASE-REFERENCE/directapply_auth.user.md) |
| directapply_auth.verification | table | false | 6 | [Details](DATABASE-REFERENCE/directapply_auth.verification.md) |
| directapply_queue.bam | table | false | 11 | [Details](DATABASE-REFERENCE/directapply_queue.bam.md) |
| directapply_queue.instance | table | false | 25 | [Details](DATABASE-REFERENCE/directapply_queue.instance.md) |
| directapply_queue.job | partitioned table | false | 37 | [Details](DATABASE-REFERENCE/directapply_queue.job.md) |
| directapply_queue.job_common | table | false | 37 | [Details](DATABASE-REFERENCE/directapply_queue.job_common.md) |
| directapply_queue.job_dependency | table | false | 4 | [Details](DATABASE-REFERENCE/directapply_queue.job_dependency.md) |
| directapply_queue.queue | table | false | 40 | [Details](DATABASE-REFERENCE/directapply_queue.queue.md) |
| directapply_queue.queue_stats | partitioned table | false | 17 | [Details](DATABASE-REFERENCE/directapply_queue.queue_stats.md) |
| directapply_queue.queue_stats_20261206 | table | false | 17 | [Details](DATABASE-REFERENCE/directapply_queue.queue_stats_20261206.md) |
| directapply_queue.queue_stats_20261207 | table | false | 17 | [Details](DATABASE-REFERENCE/directapply_queue.queue_stats_20261207.md) |
| directapply_queue.schedule | table | false | 11 | [Details](DATABASE-REFERENCE/directapply_queue.schedule.md) |
| directapply_queue.subscription | table | false | 4 | [Details](DATABASE-REFERENCE/directapply_queue.subscription.md) |
| directapply_queue.version | table | false | 6 | [Details](DATABASE-REFERENCE/directapply_queue.version.md) |
| directapply_queue.warning | table | false | 5 | [Details](DATABASE-REFERENCE/directapply_queue.warning.md) |
| public.admin_settings | table | true | 5 | [Details](DATABASE-REFERENCE/public.admin_settings.md) |
| public.admin_tasks | table | true | 19 | [Details](DATABASE-REFERENCE/public.admin_tasks.md) |
| public.classification_batch_jobs | table | true | 3 | [Details](DATABASE-REFERENCE/public.classification_batch_jobs.md) |
| public.classification_batches | table | true | 7 | [Details](DATABASE-REFERENCE/public.classification_batches.md) |
| public.classification_logs | table | true | 7 | [Details](DATABASE-REFERENCE/public.classification_logs.md) |
| public.classification_overrides | table | true | 6 | [Details](DATABASE-REFERENCE/public.classification_overrides.md) |
| public.classification_rules | table | true | 12 | [Details](DATABASE-REFERENCE/public.classification_rules.md) |
| public.classification_settings | table | true | 5 | [Details](DATABASE-REFERENCE/public.classification_settings.md) |
| public.classification_tasks | table | true | 9 | [Details](DATABASE-REFERENCE/public.classification_tasks.md) |
| public.companies | table | true | 20 | [Details](DATABASE-REFERENCE/public.companies.md) |
| public.company_boards | table | true | 22 | [Details](DATABASE-REFERENCE/public.company_boards.md) |
| public.company_import_batches | table | true | 28 | [Details](DATABASE-REFERENCE/public.company_import_batches.md) |
| public.company_import_rows | table | true | 19 | [Details](DATABASE-REFERENCE/public.company_import_rows.md) |
| public.company_sync_schedules | table | true | 9 | [Details](DATABASE-REFERENCE/public.company_sync_schedules.md) |
| public.customer_job_preferences | table | true | 7 | [Details](DATABASE-REFERENCE/public.customer_job_preferences.md) |
| public.customer_saved_jobs, customer_hidden_jobs | table | true | 3 | Jobs a person saved or hid (`saved_jobs_v1`) |
| public.customer_matching_settings | table | true | 5 | [Details](DATABASE-REFERENCE/public.customer_matching_settings.md) |
| public.customer_preferred_employment_types | table | true | 3 | [Details](DATABASE-REFERENCE/public.customer_preferred_employment_types.md) |
| public.customer_preferred_locations | table | true | 10 | [Details](DATABASE-REFERENCE/public.customer_preferred_locations.md) |
| public.customer_preferred_roles | table | true | 6 | [Details](DATABASE-REFERENCE/public.customer_preferred_roles.md) |
| public.customer_preferred_workplace_types | table | true | 3 | [Details](DATABASE-REFERENCE/public.customer_preferred_workplace_types.md) |
| public.customer_profiles | table | true | 13 | [Details](DATABASE-REFERENCE/public.customer_profiles.md) |
| public.customer_search_events | table | true | 6 | [Details](DATABASE-REFERENCE/public.customer_search_events.md) |
| public.job_activity_logs | table | true | 12 | [Details](DATABASE-REFERENCE/public.job_activity_logs.md) |
| public.job_application_clicks | table | true | 6 | [Details](DATABASE-REFERENCE/public.job_application_clicks.md) |
| public.job_categories | table | true | 9 | [Details](DATABASE-REFERENCE/public.job_categories.md) |
| public.job_classifications | table | true | 6 | [Details](DATABASE-REFERENCE/public.job_classifications.md) |
| public.job_departments | table | true | 5 | [Details](DATABASE-REFERENCE/public.job_departments.md) |
| public.job_duplicate_candidates | table | true | 13 | [Details](DATABASE-REFERENCE/public.job_duplicate_candidates.md) |
| public.job_effective_locations | table | true | 9 | [Details](DATABASE-REFERENCE/public.job_effective_locations.md) |
| public.job_effective_values | table | true | 18 | [Details](DATABASE-REFERENCE/public.job_effective_values.md) |
| public.job_ingestion_runs | table | true | 31 | [Details](DATABASE-REFERENCE/public.job_ingestion_runs.md) |
| public.job_locations | table | true | 12 | [Details](DATABASE-REFERENCE/public.job_locations.md) |
| public.job_overrides | table | true | 13 | [Details](DATABASE-REFERENCE/public.job_overrides.md) |
| public.job_reports | table | true | 12 | [Details](DATABASE-REFERENCE/public.job_reports.md) |
| public.job_review_issues | table | true | 12 | [Details](DATABASE-REFERENCE/public.job_review_issues.md) |
| public.job_role_mappings | table | true | 8 | [Details](DATABASE-REFERENCE/public.job_role_mappings.md) |
| public.job_roles | table | true | 13 | [Details](DATABASE-REFERENCE/public.job_roles.md) |
| public.job_salary_ranges | table | true | 9 | [Details](DATABASE-REFERENCE/public.job_salary_ranges.md) |
| public.job_skills | table | true | 6 | [Details](DATABASE-REFERENCE/public.job_skills.md) |
| public.jobs | table | true | 77 | [Details](DATABASE-REFERENCE/public.jobs.md) |
| public.monitoring_snapshots | table | true | 3 | [Details](DATABASE-REFERENCE/public.monitoring_snapshots.md) |
| public.normalization_rule_versions | table | true | 4 | [Details](DATABASE-REFERENCE/public.normalization_rule_versions.md) |
| public.normalization_rules | table | true | 12 | [Details](DATABASE-REFERENCE/public.normalization_rules.md) |
| public.onboarding_events | table | true | 6 | [Details](DATABASE-REFERENCE/public.onboarding_events.md) |
| public.operational_alerts | table | true | 19 | [Details](DATABASE-REFERENCE/public.operational_alerts.md) |
| public.profiles | table | true | 2 | [Details](DATABASE-REFERENCE/public.profiles.md) |
| public.role_aliases | table | true | 11 | [Details](DATABASE-REFERENCE/public.role_aliases.md) |
| public.role_families | table | true | 9 | [Details](DATABASE-REFERENCE/public.role_families.md) |
| public.role_relationships | table | true | 9 | [Details](DATABASE-REFERENCE/public.role_relationships.md) |
| public.role_skills | table | true | 10 | [Details](DATABASE-REFERENCE/public.role_skills.md) |
| public.saved_jobs | table | true | 4 | [Details](DATABASE-REFERENCE/public.saved_jobs.md) |
| public.skill_aliases | table | true | 9 | [Details](DATABASE-REFERENCE/public.skill_aliases.md) |
| public.skill_categories | table | true | 8 | [Details](DATABASE-REFERENCE/public.skill_categories.md) |
| public.skills | table | true | 11 | [Details](DATABASE-REFERENCE/public.skills.md) |
| public.sync_board_settings | table | true | 17 | [Details](DATABASE-REFERENCE/public.sync_board_settings.md) |
| public.sync_events | table | true | 7 | [Details](DATABASE-REFERENCE/public.sync_events.md) |
| public.sync_job_results | table | true | 3 | [Details](DATABASE-REFERENCE/public.sync_job_results.md) |
| public.sync_observations | table | true | 2 | [Details](DATABASE-REFERENCE/public.sync_observations.md) |
| public.sync_runs | table | true | 48 | [Details](DATABASE-REFERENCE/public.sync_runs.md) |
| public.sync_settings | table | true | 5 | [Details](DATABASE-REFERENCE/public.sync_settings.md) |
| public.sync_workers | table | true | 11 | [Details](DATABASE-REFERENCE/public.sync_workers.md) |

## Database functions

[Executable definitions](DATABASE-REFERENCE/functions.sql) include trigger guards, queue helpers, eligibility and metrics. Do not edit the snapshot instead of migrations.

## Migrations and roles

```json
{
  "migrations": [
    {
      "version": "admin_audit_sync_v2"
    },
    {
      "version": "admin_completion_v1"
    },
    {
      "version": "admin_security_v1"
    },
    {
      "version": "ats_provider_extraction_v1"
    },
    {
      "version": "better_auth_v1"
    },
    {
      "version": "companies_v1"
    },
    {
      "version": "company_boards_v1"
    },
    {
      "version": "company_daily_schedules_v1"
    },
    {
      "version": "company_default_schedule_v1"
    },
    {
      "version": "company_only_scheduling_v1"
    },
    {
      "version": "customer_completion_v1"
    },
    {
      "version": "customer_foundation_v1"
    },
    {
      "version": "customer_search_v1"
    },
    {
      "version": "extraction_activity_v1"
    },
    {
      "version": "job_ingestion_v1"
    },
    {
      "version": "job_intelligence_v1"
    },
    {
      "version": "job_management_v1"
    },
    {
      "version": "normalization_v1"
    },
    {
      "version": "synchronization_controls_v2"
    },
    {
      "version": "synchronization_v1"
    },
    {
      "version": "synchronization_worker_lock_v3"
    }
  ],
  "extensions": [
    {
      "extname": "pg_trgm",
      "extversion": "1.6"
    },
    {
      "extname": "plpgsql",
      "extversion": "1.0"
    }
  ],
  "roles": [
    {
      "rolname": "directapply_role_manager",
      "rolcanlogin": false,
      "rolsuper": false,
      "rolcreatedb": false,
      "rolcreaterole": false
    },
    {
      "rolname": "directapply_server",
      "rolcanlogin": false,
      "rolsuper": false,
      "rolcreatedb": false,
      "rolcreaterole": false
    },
    {
      "rolname": "directapply_worker",
      "rolcanlogin": false,
      "rolsuper": false,
      "rolcreatedb": false,
      "rolcreaterole": false
    }
  ]
}
```

Owner credentials are for trusted migration operations. Production web and worker connections need dedicated logins granted their corresponding group; no role in the role list above is a public default credential.

## career_site_job_checks (30 December 2026)

`public.career_site_job_checks` (board_id, external_job_id, verdict india | elsewhere | unknown | gone, lastmod, checked_at) remembers what a job page said on SAP Career Site boards. Written by the worker after the jobs are stored; rows of jobs that left the site are deleted after a complete run. The server may only read it. Migration `20261230040000_sap_career_site.sql`. See [Extraction methods](EXTRACTION-METHODS.md).

`directapply_auth.prune_old_jobs` and `directapply_auth.prune_sync_runs` (worker only) delete jobs 30 days after posting and unused run history after 30 days; index `jobs_age`. Migration `20261230060000_retention_cleanup.sql`. See [Job pipeline](JOB-PIPELINE.md).

`public.board_list_state` (board_id, etag, state_key, full_read_at) remembers when a board's whole list was last read and its ETag. Worker only. Migration `20261230070000_smart_scan.sql`. See [Job pipeline](JOB-PIPELINE.md).
