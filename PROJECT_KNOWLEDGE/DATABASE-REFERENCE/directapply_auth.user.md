# directapply_auth.user

Application table in the directapply_auth schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **false**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| name | text | false | — |
| email | text | false | — |
| emailVerified | boolean | false | false |
| image | text | true | — |
| createdAt | timestamp with time zone | false | now() |
| updatedAt | timestamp with time zone | false | now() |
| role | text | false | 'user'::text |
| banned | boolean | false | false |
| banReason | text | true | — |
| banExpires | timestamp with time zone | true | — |

## Constraints and deletion behavior

```sql
UNIQUE (email);
```

```sql
PRIMARY KEY (id);
```

```sql
CHECK ((role = ANY (ARRAY['admin'::text, 'user'::text])));
```

## Indexes

```sql
CREATE UNIQUE INDEX user_email_key ON directapply_auth."user" USING btree (email);
```

```sql
CREATE UNIQUE INDEX user_pkey ON directapply_auth."user" USING btree (id);
```

## Write guards / triggers

```sql
CREATE TRIGGER audit_directapply_role AFTER UPDATE OF role ON directapply_auth."user" FOR EACH ROW WHEN ((old.role IS DISTINCT FROM new.role)) EXECUTE FUNCTION directapply_auth.audit_role_change();
```

```sql
CREATE TRIGGER directapply_profile AFTER INSERT ON directapply_auth."user" FOR EACH ROW EXECUTE FUNCTION directapply_auth.create_profile();
```

```sql
CREATE TRIGGER guard_directapply_role BEFORE INSERT OR UPDATE ON directapply_auth."user" FOR EACH ROW EXECUTE FUNCTION directapply_auth.guard_user_role();
```

```sql
CREATE TRIGGER guard_final_administrator BEFORE DELETE OR UPDATE ON directapply_auth."user" FOR EACH ROW EXECUTE FUNCTION directapply_auth.guard_final_administrator();
```

## Policies

```json
[]
```

## Migration references

- [database/migrations/20261129140113_better_auth.sql](../../database/migrations/20261129140113_better_auth.sql)
- [database/migrations/20261129150000_admin_security.sql](../../database/migrations/20261129150000_admin_security.sql)
- [database/migrations/20261129160000_companies.sql](../../database/migrations/20261129160000_companies.sql)
- [database/migrations/20261129170000_company_boards.sql](../../database/migrations/20261129170000_company_boards.sql)
- [database/migrations/20261130020000_normalization.sql](../../database/migrations/20261130020000_normalization.sql)
- [database/migrations/20261130030000_job_ingestion.sql](../../database/migrations/20261130030000_job_ingestion.sql)
- [database/migrations/20261130040000_job_management.sql](../../database/migrations/20261130040000_job_management.sql)
- [database/migrations/20261201020000_synchronization.sql](../../database/migrations/20261201020000_synchronization.sql)
- [database/migrations/20261201030000_synchronization_controls.sql](../../database/migrations/20261201030000_synchronization_controls.sql)
- [database/migrations/20261202010000_admin_completion.sql](../../database/migrations/20261202010000_admin_completion.sql)
- [database/migrations/20261204010000_company_daily_schedules.sql](../../database/migrations/20261204010000_company_daily_schedules.sql)
- [database/migrations/20261205010000_job_intelligence.sql](../../database/migrations/20261205010000_job_intelligence.sql)
- [database/migrations/20261205020000_customer_foundation.sql](../../database/migrations/20261205020000_customer_foundation.sql)
- [database/migrations/20261205030000_customer_search.sql](../../database/migrations/20261205030000_customer_search.sql)
- [database/migrations/20261206010000_customer_completion.sql](../../database/migrations/20261206010000_customer_completion.sql)
- [database/migrations/20261209040000_remove_saved_jobs.sql](../../database/migrations/20261209040000_remove_saved_jobs.sql)

## Referencing modules

- [scripts/admin-role.mjs](../../scripts/admin-role.mjs)
- [scripts/final-qa-development.mjs](../../scripts/final-qa-development.mjs)
- [scripts/final-qa-load.mjs](../../scripts/final-qa-load.mjs)
- [scripts/provision-final-admin-qa.mjs](../../scripts/provision-final-admin-qa.mjs)
- [scripts/qa-persistence.mjs](../../scripts/qa-persistence.mjs)
- [scripts/test-worker.mjs](../../scripts/test-worker.mjs)
- [scripts/verify-admin-completion.mjs](../../scripts/verify-admin-completion.mjs)
- [scripts/verify-customer.mjs](../../scripts/verify-customer.mjs)
- [scripts/verify-ingestion.mjs](../../scripts/verify-ingestion.mjs)
- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [scripts/verify-job-management.mjs](../../scripts/verify-job-management.mjs)
- [scripts/verify-management-upgrade.mjs](../../scripts/verify-management-upgrade.mjs)
- [scripts/verify-production-runtime.mjs](../../scripts/verify-production-runtime.mjs)
- [scripts/verify-providers.mjs](../../scripts/verify-providers.mjs)
- [scripts/verify-step14-search.mjs](../../scripts/verify-step14-search.mjs)
- [scripts/verify-step15-completion.mjs](../../scripts/verify-step15-completion.mjs)
- [scripts/verify-sync.mjs](../../scripts/verify-sync.mjs)
- [server/admin/repository.ts](../../server/admin/repository.ts)
- [server/authorization.ts](../../server/authorization.ts)
- [server/customer/repository.ts](../../server/customer/repository.ts)
- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)
- [server/jobs/management-queries.ts](../../server/jobs/management-queries.ts)
- [server/jobs/management-reports.ts](../../server/jobs/management-reports.ts)
- [server/jobs/queries.ts](../../server/jobs/queries.ts)
- [server/jobs/runs.ts](../../server/jobs/runs.ts)
- [tests/admin-completion.spec.ts](../../tests/admin-completion.spec.ts)
- [tests/admin-foundation.spec.ts](../../tests/admin-foundation.spec.ts)
- [tests/admin.spec.ts](../../tests/admin.spec.ts)
- [tests/ats.spec.ts](../../tests/ats.spec.ts)
- [tests/companies.spec.ts](../../tests/companies.spec.ts)
- [tests/customer-completion.spec.ts](../../tests/customer-completion.spec.ts)
- [tests/customer-discovery.spec.ts](../../tests/customer-discovery.spec.ts)
- [tests/desktop-admin.spec.ts](../../tests/desktop-admin.spec.ts)
- [tests/ingestion.spec.ts](../../tests/ingestion.spec.ts)
- [tests/intelligence.spec.ts](../../tests/intelligence.spec.ts)
- [tests/job-management.spec.ts](../../tests/job-management.spec.ts)
- [tests/normalization-integration.spec.ts](../../tests/normalization-integration.spec.ts)
- [tests/providers.spec.ts](../../tests/providers.spec.ts)
- [tests/qa-phase-4-6.spec.ts](../../tests/qa-phase-4-6.spec.ts)
- [tests/qa-security.spec.ts](../../tests/qa-security.spec.ts)
- [tests/synchronization.spec.ts](../../tests/synchronization.spec.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
