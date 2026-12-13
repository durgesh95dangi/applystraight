# public.companies

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| name | text | false | — |
| slug | text | false | — |
| website_url | text | false | — |
| website_domain | text | true | regexp_replace(lower("substring"(website_url, '^https?://([^/:?#]+)'::text)), '^www\.'::text, ''::text) |
| careers_url | text | true | — |
| logo_url | text | true | — |
| description | text | true | — |
| industry | text | true | — |
| company_size | text | true | — |
| headquarters_city | text | true | — |
| headquarters_country | text | true | — |
| linkedin_url | text | true | — |
| status | text | false | 'active'::text |
| internal_notes | text | true | — |
| created_by | uuid | false | — |
| created_at | timestamp with time zone | false | now() |
| updated_at | timestamp with time zone | false | now() |
| version | integer | false | 1 |
| created_import_batch_id | uuid | true | — |

## Constraints and deletion behavior

```sql
CHECK (((careers_url IS NULL) OR ((length(careers_url) <= 2048) AND (careers_url ~ '^https?://[^[:space:]]+$'::text))));
```

```sql
CHECK ((updated_at >= created_at));
```

```sql
CHECK ((company_size = ANY (ARRAY['1-10'::text, '11-50'::text, '51-200'::text, '201-500'::text, '501-1000'::text, '1001-5000'::text, '5001-10000'::text, '10001+'::text])));
```

```sql
FOREIGN KEY (created_by) REFERENCES directapply_auth."user"(id) ON DELETE RESTRICT;
```

```sql
FOREIGN KEY (created_import_batch_id) REFERENCES company_import_batches(id);
```

```sql
CHECK ((length(description) <= 10000));
```

```sql
CHECK ((length(headquarters_city) <= 120));
```

```sql
CHECK ((length(headquarters_country) <= 100));
```

```sql
CHECK ((length(industry) <= 120));
```

```sql
CHECK ((length(internal_notes) <= 10000));
```

```sql
CHECK (((linkedin_url IS NULL) OR ((length(linkedin_url) <= 2048) AND (linkedin_url ~ '^https?://[^[:space:]]+$'::text))));
```

```sql
CHECK (((logo_url IS NULL) OR ((length(logo_url) <= 2048) AND (logo_url ~ '^https?://[^[:space:]]+$'::text))));
```

```sql
CHECK (((length(btrim(name)) >= 1) AND (length(btrim(name)) <= 200)));
```

```sql
PRIMARY KEY (id);
```

```sql
CHECK ((slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text));
```

```sql
UNIQUE (slug);
```

```sql
CHECK ((status = ANY (ARRAY['active'::text, 'inactive'::text])));
```

```sql
CHECK ((version > 0));
```

```sql
CHECK (((website_domain IS NOT NULL) AND (website_domain <> ''::text) AND (website_domain !~ '@'::text)));
```

```sql
UNIQUE (website_domain);
```

```sql
CHECK (((length(website_url) <= 2048) AND (website_url ~ '^https?://[^[:space:]]+$'::text)));
```

## Indexes

```sql
CREATE INDEX companies_active_created_idx ON public.companies USING btree (created_at DESC, id DESC) WHERE (status = 'active'::text);
```

```sql
CREATE INDEX companies_active_name_idx ON public.companies USING btree (lower(name), id) WHERE (status = 'active'::text);
```

```sql
CREATE INDEX companies_careers_filter ON public.companies USING btree (id) WHERE (careers_url IS NOT NULL);
```

```sql
CREATE INDEX companies_country_filter ON public.companies USING btree (lower(headquarters_country));
```

```sql
CREATE INDEX companies_created_order ON public.companies USING btree (created_at DESC, id);
```

```sql
CREATE INDEX companies_industry_filter ON public.companies USING btree (lower(industry));
```

```sql
CREATE INDEX companies_name_order ON public.companies USING btree (lower(name), id);
```

```sql
CREATE INDEX companies_name_trgm_idx ON public.companies USING gin (lower(name) gin_trgm_ops) WHERE (status = 'active'::text);
```

```sql
CREATE UNIQUE INDEX companies_pkey ON public.companies USING btree (id);
```

```sql
CREATE INDEX companies_search ON public.companies USING gin (name gin_trgm_ops, website_domain gin_trgm_ops, industry gin_trgm_ops);
```

```sql
CREATE UNIQUE INDEX companies_slug_key ON public.companies USING btree (slug);
```

```sql
CREATE INDEX companies_status_filter ON public.companies USING btree (status, created_at DESC);
```

```sql
CREATE INDEX companies_updated_order ON public.companies USING btree (updated_at DESC, id);
```

```sql
CREATE UNIQUE INDEX companies_website_domain_key ON public.companies USING btree (website_domain);
```

## Write guards / triggers

```sql
CREATE TRIGGER company_audit_write AFTER INSERT OR UPDATE ON public.companies FOR EACH ROW EXECUTE FUNCTION directapply_auth.audit_company_write();
```

```sql
CREATE TRIGGER company_before_write BEFORE INSERT OR UPDATE ON public.companies FOR EACH ROW EXECUTE FUNCTION directapply_auth.company_before_write();
```

```sql
CREATE TRIGGER guard_0_company_import BEFORE INSERT OR UPDATE ON public.companies FOR EACH ROW EXECUTE FUNCTION directapply_auth.guard_import_write();
```

```sql
CREATE TRIGGER new_company_daily_schedule AFTER INSERT ON public.companies FOR EACH ROW EXECUTE FUNCTION directapply_auth.new_company_daily_schedule();
```

## Policies

```json
[
  {
    "policyname": "companies_server_select",
    "roles": "{directapply_server}",
    "cmd": "SELECT",
    "qual": "true",
    "with_check": null
  },
  {
    "policyname": "companies_server_insert",
    "roles": "{directapply_server}",
    "cmd": "INSERT",
    "qual": null,
    "with_check": "true"
  },
  {
    "policyname": "companies_server_update",
    "roles": "{directapply_server}",
    "cmd": "UPDATE",
    "qual": "true",
    "with_check": "true"
  },
  {
    "policyname": "sync_company_lock",
    "roles": "{directapply_worker}",
    "cmd": "UPDATE",
    "qual": "true",
    "with_check": "false"
  },
  {
    "policyname": "sync_read",
    "roles": "{directapply_worker}",
    "cmd": "SELECT",
    "qual": "true",
    "with_check": null
  },
  {
    "policyname": "import_company_writes",
    "roles": "{directapply_worker}",
    "cmd": "ALL",
    "qual": "true",
    "with_check": "true"
  }
]
```

## Migration references

- [database/migrations/20261129160000_companies.sql](../../database/migrations/20261129160000_companies.sql)
- [database/migrations/20261129170000_company_boards.sql](../../database/migrations/20261129170000_company_boards.sql)
- [database/migrations/20261130030000_job_ingestion.sql](../../database/migrations/20261130030000_job_ingestion.sql)
- [database/migrations/20261201020000_synchronization.sql](../../database/migrations/20261201020000_synchronization.sql)
- [database/migrations/20261202010000_admin_completion.sql](../../database/migrations/20261202010000_admin_completion.sql)
- [database/migrations/20261204010000_company_daily_schedules.sql](../../database/migrations/20261204010000_company_daily_schedules.sql)
- [database/migrations/20261204030000_company_default_schedule.sql](../../database/migrations/20261204030000_company_default_schedule.sql)
- [database/migrations/20261205040000_customer_search_perf.sql](../../database/migrations/20261205040000_customer_search_perf.sql)
- [database/migrations/20261206010000_customer_completion.sql](../../database/migrations/20261206010000_customer_completion.sql)
- [database/migrations/20261209010000_ats_providers_expansion.sql](../../database/migrations/20261209010000_ats_providers_expansion.sql)
- [database/migrations/20261209040000_remove_saved_jobs.sql](../../database/migrations/20261209040000_remove_saved_jobs.sql)
- [database/migrations/20261210010000_sap_career_sources.sql](../../database/migrations/20261210010000_sap_career_sources.sql)
- [database/migrations/20261210020000_ashby_board_identifiers.sql](../../database/migrations/20261210020000_ashby_board_identifiers.sql)

## Referencing modules

- [scripts/final-qa-development.mjs](../../scripts/final-qa-development.mjs)
- [scripts/final-qa-reconciliation.mjs](../../scripts/final-qa-reconciliation.mjs)
- [scripts/verify-admin-completion.mjs](../../scripts/verify-admin-completion.mjs)
- [scripts/verify-customer.mjs](../../scripts/verify-customer.mjs)
- [scripts/verify-step14-search.mjs](../../scripts/verify-step14-search.mjs)
- [scripts/verify-step15-completion.mjs](../../scripts/verify-step15-completion.mjs)
- [server/admin/repository.ts](../../server/admin/repository.ts)
- [server/ats/repository.ts](../../server/ats/repository.ts)
- [server/ats/service.ts](../../server/ats/service.ts)
- [server/companies/repository.ts](../../server/companies/repository.ts)
- [server/customer/companies-directory.ts](../../server/customer/companies-directory.ts)
- [server/customer/job-detail.ts](../../server/customer/job-detail.ts)
- [server/customer/matching.ts](../../server/customer/matching.ts)
- [server/customer/repository.ts](../../server/customer/repository.ts)
- [server/customer/search.ts](../../server/customer/search.ts)
- [server/customer/seo.ts](../../server/customer/seo.ts)
- [server/imports/repository.ts](../../server/imports/repository.ts)
- [server/imports/worker.ts](../../server/imports/worker.ts)
- [server/intelligence/matching.ts](../../server/intelligence/matching.ts)
- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)
- [server/jobs/effective.ts](../../server/jobs/effective.ts)
- [server/jobs/management-queries.ts](../../server/jobs/management-queries.ts)
- [server/jobs/management-reports.ts](../../server/jobs/management-reports.ts)
- [server/jobs/management.ts](../../server/jobs/management.ts)
- [server/jobs/queries.ts](../../server/jobs/queries.ts)
- [server/jobs/repository.ts](../../server/jobs/repository.ts)
- [server/jobs/runs.ts](../../server/jobs/runs.ts)
- [server/monitoring/repository.ts](../../server/monitoring/repository.ts)
- [server/sync/company-schedules.ts](../../server/sync/company-schedules.ts)
- [server/sync/repository.ts](../../server/sync/repository.ts)
- [server/sync/service.ts](../../server/sync/service.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)
- [tests/admin-completion.spec.ts](../../tests/admin-completion.spec.ts)
- [tests/ats.spec.ts](../../tests/ats.spec.ts)
- [tests/companies.spec.ts](../../tests/companies.spec.ts)
- [tests/qa-phase-4-6.spec.ts](../../tests/qa-phase-4-6.spec.ts)
- [tests/synchronization.spec.ts](../../tests/synchronization.spec.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
