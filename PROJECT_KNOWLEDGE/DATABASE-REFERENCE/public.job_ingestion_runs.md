# public.job_ingestion_runs

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| company_id | uuid | true | — |
| board_id | uuid | true | — |
| source_provider | text | true | — |
| triggered_by | uuid | true | — |
| trigger_type | text | false | 'manual'::text |
| status | text | false | — |
| started_at | timestamp with time zone | false | clock_timestamp() |
| completed_at | timestamp with time zone | true | — |
| duration_ms | integer | true | — |
| source_records_received | integer | true | — |
| extracted_records | integer | false | 0 |
| normalized_records | integer | false | 0 |
| new_jobs | integer | false | 0 |
| updated_jobs | integer | false | 0 |
| normalization_only_updates | integer | false | 0 |
| unchanged_jobs | integer | false | 0 |
| skipped_jobs | integer | false | 0 |
| failed_jobs | integer | false | 0 |
| duplicate_source_records | integer | false | 0 |
| potential_duplicate_candidates | integer | false | 0 |
| normalization_version | text | true | — |
| snapshot_complete | boolean | false | false |
| error_code | text | true | — |
| error_message | text | true | — |
| warnings | jsonb | false | '[]'::jsonb |
| lease_token | uuid | false | gen_random_uuid() |
| lease_expires_at | timestamp with time zone | false | (clock_timestamp() + '00:02:00'::interval) |
| created_at | timestamp with time zone | false | now() |
| excluded_records | integer | false | 0 |
| sync_run_id | uuid | true | — |

## Constraints and deletion behavior

```sql
FOREIGN KEY (board_id, company_id, source_provider) REFERENCES company_boards(id, company_id, provider) ON DELETE RESTRICT;
```

```sql
CHECK (((completed_at IS NULL) OR (completed_at >= started_at)));
```

```sql
FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE RESTRICT;
```

```sql
CHECK ((duplicate_source_records >= 0));
```

```sql
CHECK ((duration_ms >= 0));
```

```sql
CHECK ((length(error_code) <= 80));
```

```sql
CHECK ((length(error_message) <= 300));
```

```sql
CHECK ((excluded_records >= 0));
```

```sql
CHECK ((extracted_records >= 0));
```

```sql
CHECK ((failed_jobs >= 0));
```

```sql
CHECK ((new_jobs >= 0));
```

```sql
CHECK ((normalization_only_updates >= 0));
```

```sql
CHECK ((normalized_records >= 0));
```

```sql
PRIMARY KEY (id);
```

```sql
CHECK ((potential_duplicate_candidates >= 0));
```

```sql
CHECK ((skipped_jobs >= 0));
```

```sql
CHECK ((source_records_received >= 0));
```

```sql
CHECK ((status = ANY (ARRAY['pending'::text, 'running'::text, 'completed'::text, 'partial'::text, 'failed'::text])));
```

```sql
FOREIGN KEY (sync_run_id) REFERENCES sync_runs(id);
```

```sql
CHECK ((trigger_type = ANY (ARRAY['manual'::text, 'scheduled'::text, 'manual_sync'::text, 'initial_sync'::text])));
```

```sql
FOREIGN KEY (triggered_by) REFERENCES directapply_auth."user"(id) ON DELETE RESTRICT;
```

```sql
CHECK ((unchanged_jobs >= 0));
```

```sql
CHECK ((updated_jobs >= 0));
```

```sql
CHECK (((jsonb_typeof(warnings) = 'array'::text) AND (octet_length((warnings)::text) <= 12000)));
```

## Indexes

```sql
CREATE INDEX ingestion_company_history ON public.job_ingestion_runs USING btree (company_id, started_at DESC, id);
```

```sql
CREATE INDEX ingestion_lease ON public.job_ingestion_runs USING btree (lease_expires_at) WHERE (status = ANY (ARRAY['pending'::text, 'running'::text]));
```

```sql
CREATE UNIQUE INDEX ingestion_one_board ON public.job_ingestion_runs USING btree (board_id) WHERE (status = ANY (ARRAY['pending'::text, 'running'::text]));
```

```sql
CREATE INDEX ingestion_recent ON public.job_ingestion_runs USING btree (started_at DESC, id);
```

```sql
CREATE UNIQUE INDEX job_ingestion_runs_pkey ON public.job_ingestion_runs USING btree (id);
```

## Write guards / triggers

None on this object.

## Policies

```json
[
  {
    "policyname": "job_server_select",
    "roles": "{directapply_server}",
    "cmd": "SELECT",
    "qual": "true",
    "with_check": null
  },
  {
    "policyname": "job_server_insert",
    "roles": "{directapply_server}",
    "cmd": "INSERT",
    "qual": null,
    "with_check": "true"
  },
  {
    "policyname": "job_server_update",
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

- [database/migrations/20261130030000_job_ingestion.sql](../../database/migrations/20261130030000_job_ingestion.sql)
- [database/migrations/20261201010000_ats_provider_extraction.sql](../../database/migrations/20261201010000_ats_provider_extraction.sql)
- [database/migrations/20261201020000_synchronization.sql](../../database/migrations/20261201020000_synchronization.sql)
- [database/migrations/20261202010000_admin_completion.sql](../../database/migrations/20261202010000_admin_completion.sql)
- [database/migrations/20261209020000_role_import_policy.sql](../../database/migrations/20261209020000_role_import_policy.sql)
- [database/migrations/20261209030000_job_24h_retention.sql](../../database/migrations/20261209030000_job_24h_retention.sql)
- [database/migrations/20261209040000_remove_saved_jobs.sql](../../database/migrations/20261209040000_remove_saved_jobs.sql)
- [database/migrations/20261210030000_fixed_daily_24h_window.sql](../../database/migrations/20261210030000_fixed_daily_24h_window.sql)

## Referencing modules

- [scripts/final-qa-reconciliation.mjs](../../scripts/final-qa-reconciliation.mjs)
- [scripts/verify-customer.mjs](../../scripts/verify-customer.mjs)
- [scripts/verify-step15-completion.mjs](../../scripts/verify-step15-completion.mjs)
- [server/ats/repository.ts](../../server/ats/repository.ts)
- [server/jobs/queries.ts](../../server/jobs/queries.ts)
- [server/jobs/repository.ts](../../server/jobs/repository.ts)
- [server/jobs/runs.ts](../../server/jobs/runs.ts)
- [server/sync/repository.ts](../../server/sync/repository.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)
- [tests/ingestion.spec.ts](../../tests/ingestion.spec.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
