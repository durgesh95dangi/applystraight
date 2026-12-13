# directapply_auth.schema_migrations

Application table in the directapply_auth schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **false**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| version | text | false | — |

## Constraints and deletion behavior

```sql
PRIMARY KEY (version);
```

## Indexes

```sql
CREATE UNIQUE INDEX schema_migrations_pkey ON directapply_auth.schema_migrations USING btree (version);
```

## Write guards / triggers

None on this object.

## Policies

```json
[]
```

## Migration references

- [database/migrations/20261129140113_better_auth.sql](../../database/migrations/20261129140113_better_auth.sql)
- [database/migrations/20261129150000_admin_security.sql](../../database/migrations/20261129150000_admin_security.sql)
- [database/migrations/20261129160000_companies.sql](../../database/migrations/20261129160000_companies.sql)
- [database/migrations/20261129170000_company_boards.sql](../../database/migrations/20261129170000_company_boards.sql)
- [database/migrations/20261130010000_extraction_activity.sql](../../database/migrations/20261130010000_extraction_activity.sql)
- [database/migrations/20261130020000_normalization.sql](../../database/migrations/20261130020000_normalization.sql)
- [database/migrations/20261130030000_job_ingestion.sql](../../database/migrations/20261130030000_job_ingestion.sql)
- [database/migrations/20261130040000_job_management.sql](../../database/migrations/20261130040000_job_management.sql)
- [database/migrations/20261201010000_ats_provider_extraction.sql](../../database/migrations/20261201010000_ats_provider_extraction.sql)
- [database/migrations/20261201020000_synchronization.sql](../../database/migrations/20261201020000_synchronization.sql)
- [database/migrations/20261201030000_synchronization_controls.sql](../../database/migrations/20261201030000_synchronization_controls.sql)
- [database/migrations/20261201040000_synchronization_worker_lock.sql](../../database/migrations/20261201040000_synchronization_worker_lock.sql)
- [database/migrations/20261202010000_admin_completion.sql](../../database/migrations/20261202010000_admin_completion.sql)
- [database/migrations/20261202020000_admin_audit_sync.sql](../../database/migrations/20261202020000_admin_audit_sync.sql)
- [database/migrations/20261204010000_company_daily_schedules.sql](../../database/migrations/20261204010000_company_daily_schedules.sql)
- [database/migrations/20261204020000_company_only_scheduling.sql](../../database/migrations/20261204020000_company_only_scheduling.sql)
- [database/migrations/20261204030000_company_default_schedule.sql](../../database/migrations/20261204030000_company_default_schedule.sql)
- [database/migrations/20261205010000_job_intelligence.sql](../../database/migrations/20261205010000_job_intelligence.sql)
- [database/migrations/20261205020000_customer_foundation.sql](../../database/migrations/20261205020000_customer_foundation.sql)
- [database/migrations/20261205030000_customer_search.sql](../../database/migrations/20261205030000_customer_search.sql)
- [database/migrations/20261206010000_customer_completion.sql](../../database/migrations/20261206010000_customer_completion.sql)
- [database/migrations/20261209010000_ats_providers_expansion.sql](../../database/migrations/20261209010000_ats_providers_expansion.sql)
- [database/migrations/20261209020000_role_import_policy.sql](../../database/migrations/20261209020000_role_import_policy.sql)
- [database/migrations/20261209030000_job_24h_retention.sql](../../database/migrations/20261209030000_job_24h_retention.sql)
- [database/migrations/20261209040000_remove_saved_jobs.sql](../../database/migrations/20261209040000_remove_saved_jobs.sql)
- [database/migrations/20261210010000_sap_career_sources.sql](../../database/migrations/20261210010000_sap_career_sources.sql)
- [database/migrations/20261210020000_ashby_board_identifiers.sql](../../database/migrations/20261210020000_ashby_board_identifiers.sql)
- [database/migrations/20261210030000_fixed_daily_24h_window.sql](../../database/migrations/20261210030000_fixed_daily_24h_window.sql)
- [database/migrations/20261210040000_oracle_hexaware.sql](../../database/migrations/20261210040000_oracle_hexaware.sql)
- [database/migrations/20261210050000_capgemini_country_sources.sql](../../database/migrations/20261210050000_capgemini_country_sources.sql)
- [database/migrations/20261210060000_capgemini_us_country_source.sql](../../database/migrations/20261210060000_capgemini_us_country_source.sql)

## Referencing modules

- [scripts/migrate.mjs](../../scripts/migrate.mjs)
- [scripts/verify-step14-search.mjs](../../scripts/verify-step14-search.mjs)
- [scripts/verify-step15-completion.mjs](../../scripts/verify-step15-completion.mjs)
- [tests/ats.spec.ts](../../tests/ats.spec.ts)
- [tests/companies.spec.ts](../../tests/companies.spec.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
