# public.sync_runs

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| board_id | uuid | false | — |
| company_id | uuid | false | — |
| provider | text | false | — |
| trigger_type | text | false | — |
| requested_by | uuid | true | — |
| priority | integer | false | 0 |
| status | text | false | 'pending'::text |
| enqueued_at | timestamp with time zone | true | — |
| scheduled_at | timestamp with time zone | false | now() |
| started_at | timestamp with time zone | true | — |
| completed_at | timestamp with time zone | true | — |
| attempt | integer | false | 0 |
| worker_id | uuid | true | — |
| lease_token | uuid | true | — |
| lease_expires_at | timestamp with time zone | true | — |
| cancel_requested | boolean | false | false |
| ingestion_run_id | uuid | true | — |
| source_records | integer | true | — |
| observed_count | integer | true | — |
| extracted_count | integer | true | — |
| new_jobs | integer | false | 0 |
| updated_jobs | integer | false | 0 |
| unchanged_jobs | integer | false | 0 |
| skipped_jobs | integer | false | 0 |
| failed_jobs | integer | false | 0 |
| missing_jobs | integer | false | 0 |
| closed_jobs | integer | false | 0 |
| reopened_jobs | integer | false | 0 |
| published_jobs | integer | false | 0 |
| snapshot_complete | boolean | false | false |
| identity_complete | boolean | false | false |
| reconciled_at | timestamp with time zone | true | — |
| anomaly | boolean | false | false |
| anomaly_ids | uuid[] | false | '{}'::uuid[] |
| anomaly_approved_by | uuid | true | — |
| anomaly_approved_at | timestamp with time zone | true | — |
| review_reason | text | true | — |
| error_code | text | true | — |
| warnings | jsonb | false | '[]'::jsonb |
| normalization_only_updates | integer | false | 0 |
| processing_version | integer | true | — |
| max_attempts | integer | false | 4 |
| observation_completed_at | timestamp with time zone | true | — |
| import_batch_id | uuid | true | — |
| request_count | integer | true | — |
| response_bytes | bigint | true | — |
| retrieval_ms | double precision | true | — |

## Constraints and deletion behavior

```sql
FOREIGN KEY (anomaly_approved_by) REFERENCES directapply_auth."user"(id);
```

```sql
FOREIGN KEY (board_id) REFERENCES company_boards(id);
```

```sql
FOREIGN KEY (company_id) REFERENCES companies(id);
```

```sql
FOREIGN KEY (import_batch_id) REFERENCES company_import_batches(id);
```

```sql
PRIMARY KEY (id);
```

```sql
CHECK (((priority >= 0) AND (priority <= 100)));
```

```sql
CHECK ((provider = ANY (ARRAY['greenhouse'::text, 'lever'::text, 'ashby'::text])));
```

```sql
FOREIGN KEY (requested_by) REFERENCES directapply_auth."user"(id);
```

```sql
CHECK ((status = ANY (ARRAY['pending'::text, 'running'::text, 'retry'::text, 'completed'::text, 'partial'::text, 'failed'::text, 'cancelled'::text, 'skipped'::text])));
```

```sql
CHECK ((trigger_type = ANY (ARRAY['scheduled'::text, 'manual_sync'::text, 'initial_sync'::text])));
```

```sql
CHECK ((jsonb_array_length(warnings) <= 20));
```

```sql
FOREIGN KEY (worker_id) REFERENCES sync_workers(id);
```

## Indexes

```sql
CREATE UNIQUE INDEX sync_one_active_board ON public.sync_runs USING btree (board_id) WHERE (status = ANY (ARRAY['pending'::text, 'running'::text, 'retry'::text]));
```

```sql
CREATE INDEX sync_run_board_history ON public.sync_runs USING btree (board_id, scheduled_at DESC, id);
```

```sql
CREATE INDEX sync_run_history ON public.sync_runs USING btree (completed_at DESC, id);
```

```sql
CREATE INDEX sync_run_provider_history ON public.sync_runs USING btree (provider, scheduled_at DESC);
```

```sql
CREATE INDEX sync_run_queue ON public.sync_runs USING btree (status, scheduled_at, priority DESC);
```

```sql
CREATE UNIQUE INDEX sync_runs_pkey ON public.sync_runs USING btree (id);
```

## Write guards / triggers

None on this object.

## Policies

```json
[
  {
    "policyname": "sync_backend",
    "roles": "{directapply_server,directapply_worker}",
    "cmd": "ALL",
    "qual": "true",
    "with_check": "true"
  }
]
```

## Migration references

- [database/migrations/20261201020000_synchronization.sql](../../database/migrations/20261201020000_synchronization.sql)
- [database/migrations/20261201030000_synchronization_controls.sql](../../database/migrations/20261201030000_synchronization_controls.sql)
- [database/migrations/20261202010000_admin_completion.sql](../../database/migrations/20261202010000_admin_completion.sql)
- [database/migrations/20261204020000_company_only_scheduling.sql](../../database/migrations/20261204020000_company_only_scheduling.sql)
- [database/migrations/20261209010000_ats_providers_expansion.sql](../../database/migrations/20261209010000_ats_providers_expansion.sql)
- [database/migrations/20261209030000_job_24h_retention.sql](../../database/migrations/20261209030000_job_24h_retention.sql)
- [database/migrations/20261209040000_remove_saved_jobs.sql](../../database/migrations/20261209040000_remove_saved_jobs.sql)
- [database/migrations/20261210010000_sap_career_sources.sql](../../database/migrations/20261210010000_sap_career_sources.sql)
- [database/migrations/20261210030000_fixed_daily_24h_window.sql](../../database/migrations/20261210030000_fixed_daily_24h_window.sql)
- [database/migrations/20261210040000_oracle_hexaware.sql](../../database/migrations/20261210040000_oracle_hexaware.sql)
- [database/migrations/20261210050000_capgemini_country_sources.sql](../../database/migrations/20261210050000_capgemini_country_sources.sql)

## Referencing modules

- [scripts/sync-health.mjs](../../scripts/sync-health.mjs)
- [scripts/sync-local.mjs](../../scripts/sync-local.mjs)
- [scripts/verify-admin-completion.mjs](../../scripts/verify-admin-completion.mjs)
- [scripts/verify-sync-edges.mjs](../../scripts/verify-sync-edges.mjs)
- [scripts/verify-sync.mjs](../../scripts/verify-sync.mjs)
- [server/admin/repository.ts](../../server/admin/repository.ts)
- [server/companies/repository.ts](../../server/companies/repository.ts)
- [server/imports/repository.ts](../../server/imports/repository.ts)
- [server/imports/worker.ts](../../server/imports/worker.ts)
- [server/jobs/repository.ts](../../server/jobs/repository.ts)
- [server/jobs/runs.ts](../../server/jobs/runs.ts)
- [server/monitoring/repository.ts](../../server/monitoring/repository.ts)
- [server/sync/repository.ts](../../server/sync/repository.ts)
- [server/sync/service.ts](../../server/sync/service.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)
- [tests/admin-completion.spec.ts](../../tests/admin-completion.spec.ts)
- [tests/synchronization.spec.ts](../../tests/synchronization.spec.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
