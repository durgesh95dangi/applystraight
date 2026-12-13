# public.job_effective_values

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| job_id | uuid | false | — |
| title_normalized | text | false | — |
| normalized_role_id | text | true | — |
| job_category_id | text | false | — |
| seniority_level | text | false | — |
| workplace_type | text | false | — |
| employment_type | text | false | — |
| contract_type | text | false | — |
| remote_eligibility | text | false | — |
| data_quality_score | integer | false | — |
| normalization_status | text | false | — |
| has_overrides | boolean | false | — |
| override_conflicts | integer | false | 0 |
| needs_review | boolean | false | — |
| publication_errors | text[] | false | '{}'::text[] |
| data | jsonb | false | — |
| search_document | tsvector | true | to_tsvector('simple'::regconfig, ((title_normalized \|\| ' '::text) \|\| COALESCE((data ->> 'description_text'::text), ''::text))) |
| updated_at | timestamp with time zone | false | clock_timestamp() |

## Constraints and deletion behavior

```sql
CHECK (((data_quality_score >= 0) AND (data_quality_score <= 100)));
```

```sql
FOREIGN KEY (job_category_id) REFERENCES job_categories(id);
```

```sql
FOREIGN KEY (job_id) REFERENCES jobs(id);
```

```sql
FOREIGN KEY (normalized_role_id) REFERENCES job_roles(id);
```

```sql
PRIMARY KEY (job_id);
```

## Indexes

```sql
CREATE INDEX effective_apply_valid_idx ON public.job_effective_values USING btree (job_id) WHERE ((data ->> 'apply_url'::text) ~ '^https?://[^[:space:]]+$'::text);
```

```sql
CREATE INDEX effective_attrs_apply_valid_idx ON public.job_effective_values USING btree (job_id, job_category_id, normalized_role_id, workplace_type, employment_type, seniority_level) WHERE ((data ->> 'apply_url'::text) ~ '^https?://[^[:space:]]+$'::text);
```

```sql
CREATE INDEX effective_cat_role_attrs_idx ON public.job_effective_values USING btree (job_category_id, normalized_role_id, workplace_type, employment_type, seniority_level);
```

```sql
CREATE INDEX effective_classification ON public.job_effective_values USING btree (job_category_id, normalized_role_id, seniority_level);
```

```sql
CREATE INDEX effective_json ON public.job_effective_values USING gin (data jsonb_path_ops);
```

```sql
CREATE INDEX effective_review ON public.job_effective_values USING btree (needs_review, data_quality_score, job_id);
```

```sql
CREATE INDEX effective_search ON public.job_effective_values USING gin (search_document);
```

```sql
CREATE INDEX effective_search_doc_idx ON public.job_effective_values USING gin (search_document);
```

```sql
CREATE INDEX effective_title ON public.job_effective_values USING btree (lower(title_normalized), job_id);
```

```sql
CREATE INDEX effective_title_trgm_idx ON public.job_effective_values USING gin (lower(title_normalized) gin_trgm_ops);
```

```sql
CREATE INDEX effective_workplace ON public.job_effective_values USING btree (workplace_type, employment_type, remote_eligibility);
```

```sql
CREATE UNIQUE INDEX job_effective_values_pkey ON public.job_effective_values USING btree (job_id);
```

## Write guards / triggers

None on this object.

## Policies

```json
[
  {
    "policyname": "management_read",
    "roles": "{directapply_server}",
    "cmd": "SELECT",
    "qual": "true",
    "with_check": null
  },
  {
    "policyname": "management_insert",
    "roles": "{directapply_server}",
    "cmd": "INSERT",
    "qual": null,
    "with_check": "true"
  },
  {
    "policyname": "management_update",
    "roles": "{directapply_server}",
    "cmd": "UPDATE",
    "qual": "true",
    "with_check": "true"
  },
  {
    "policyname": "sync_backend",
    "roles": "{directapply_worker}",
    "cmd": "ALL",
    "qual": "true",
    "with_check": "true"
  }
]
```

## Migration references

- [database/migrations/20261130040000_job_management.sql](../../database/migrations/20261130040000_job_management.sql)
- [database/migrations/20261201020000_synchronization.sql](../../database/migrations/20261201020000_synchronization.sql)
- [database/migrations/20261205030000_customer_search.sql](../../database/migrations/20261205030000_customer_search.sql)
- [database/migrations/20261205040000_customer_search_perf.sql](../../database/migrations/20261205040000_customer_search_perf.sql)
- [database/migrations/20261209030000_job_24h_retention.sql](../../database/migrations/20261209030000_job_24h_retention.sql)
- [database/migrations/20261209040000_remove_saved_jobs.sql](../../database/migrations/20261209040000_remove_saved_jobs.sql)
- [database/migrations/20261210030000_fixed_daily_24h_window.sql](../../database/migrations/20261210030000_fixed_daily_24h_window.sql)

## Referencing modules

- [scripts/final-qa-reconciliation.mjs](../../scripts/final-qa-reconciliation.mjs)
- [scripts/verify-customer.mjs](../../scripts/verify-customer.mjs)
- [scripts/verify-ingestion.mjs](../../scripts/verify-ingestion.mjs)
- [scripts/verify-job-management.mjs](../../scripts/verify-job-management.mjs)
- [scripts/verify-step14-search.mjs](../../scripts/verify-step14-search.mjs)
- [scripts/verify-step15-completion.mjs](../../scripts/verify-step15-completion.mjs)
- [scripts/verify-sync-edges.mjs](../../scripts/verify-sync-edges.mjs)
- [server/admin/repository.ts](../../server/admin/repository.ts)
- [server/customer/companies-directory.ts](../../server/customer/companies-directory.ts)
- [server/customer/job-detail.ts](../../server/customer/job-detail.ts)
- [server/customer/matching.ts](../../server/customer/matching.ts)
- [server/customer/repository.ts](../../server/customer/repository.ts)
- [server/customer/search.ts](../../server/customer/search.ts)
- [server/customer/seo.ts](../../server/customer/seo.ts)
- [server/intelligence/matching.ts](../../server/intelligence/matching.ts)
- [server/jobs/effective.ts](../../server/jobs/effective.ts)
- [server/jobs/management-queries.ts](../../server/jobs/management-queries.ts)
- [server/jobs/management-reports.ts](../../server/jobs/management-reports.ts)
- [server/jobs/management.ts](../../server/jobs/management.ts)
- [server/monitoring/repository.ts](../../server/monitoring/repository.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
