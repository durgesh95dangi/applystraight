# public.job_overrides

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| job_id | uuid | false | — |
| field_name | text | false | — |
| override_value | jsonb | false | — |
| source_value_at_creation | jsonb | false | — |
| reason | text | false | — |
| is_active | boolean | false | true |
| needs_review | boolean | false | false |
| created_by | uuid | false | — |
| updated_by | uuid | false | — |
| created_at | timestamp with time zone | false | clock_timestamp() |
| updated_at | timestamp with time zone | false | clock_timestamp() |
| removed_at | timestamp with time zone | true | — |

## Constraints and deletion behavior

```sql
FOREIGN KEY (created_by) REFERENCES directapply_auth."user"(id);
```

```sql
CHECK ((field_name = ANY (ARRAY['title_normalized'::text, 'normalized_role_id'::text, 'job_category_id'::text, 'seniority_level'::text, 'departments_normalized'::text, 'teams_normalized'::text, 'locations'::text, 'workplace_type'::text, 'remote_eligibility'::text, 'remote_eligible_countries'::text, 'remote_eligible_regions'::text, 'employment_type'::text, 'contract_type'::text, 'working_hours_type'::text, 'salary_ranges'::text, 'description_html_sanitized'::text, 'apply_url'::text])));
```

```sql
FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE RESTRICT;
```

```sql
CHECK ((octet_length((override_value)::text) <= 100000));
```

```sql
PRIMARY KEY (id);
```

```sql
CHECK (((length(btrim(reason)) >= 3) AND (length(btrim(reason)) <= 1000)));
```

```sql
FOREIGN KEY (updated_by) REFERENCES directapply_auth."user"(id);
```

## Indexes

```sql
CREATE UNIQUE INDEX job_override_active ON public.job_overrides USING btree (job_id, field_name) WHERE is_active;
```

```sql
CREATE INDEX job_override_history ON public.job_overrides USING btree (job_id, created_at DESC);
```

```sql
CREATE UNIQUE INDEX job_overrides_pkey ON public.job_overrides USING btree (id);
```

## Write guards / triggers

```sql
CREATE TRIGGER classification_legacy_override AFTER INSERT OR DELETE OR UPDATE ON public.job_overrides FOR EACH ROW EXECUTE FUNCTION directapply_auth.enqueue_classification_override();
```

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
    "policyname": "sync_override_review",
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
- [database/migrations/20261205010000_job_intelligence.sql](../../database/migrations/20261205010000_job_intelligence.sql)
- [database/migrations/20261209030000_job_24h_retention.sql](../../database/migrations/20261209030000_job_24h_retention.sql)
- [database/migrations/20261209040000_remove_saved_jobs.sql](../../database/migrations/20261209040000_remove_saved_jobs.sql)
- [database/migrations/20261210030000_fixed_daily_24h_window.sql](../../database/migrations/20261210030000_fixed_daily_24h_window.sql)

## Referencing modules

- [scripts/verify-sync-edges.mjs](../../scripts/verify-sync-edges.mjs)
- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)
- [server/jobs/effective.ts](../../server/jobs/effective.ts)
- [server/jobs/management-queries.ts](../../server/jobs/management-queries.ts)
- [server/jobs/management.ts](../../server/jobs/management.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
