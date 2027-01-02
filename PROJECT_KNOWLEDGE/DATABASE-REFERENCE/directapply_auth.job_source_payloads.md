# directapply_auth.job_source_payloads

Since 29 December 2026 `raw_source_data` holds only the last day to apply, or null. See [Job pipeline](../JOB-PIPELINE.md), "Fields we keep".

Application table in the directapply_auth schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| job_id | uuid | false | — |
| source_provider | text | false | — |
| raw_source_data | jsonb | true | — |
| source_metadata | jsonb | true | — |
| accepted_input | jsonb | false | — |
| payload_hash | text | false | — |
| source_content_hash | text | false | — |
| source_updated_at | timestamp with time zone | true | — |
| captured_at | timestamp with time zone | false | — |
| updated_at | timestamp with time zone | false | clock_timestamp() |

## Constraints and deletion behavior

```sql
CHECK (((octet_length(COALESCE((raw_source_data)::text, ''::text)) + octet_length((accepted_input)::text)) <= 2097152));
```

```sql
FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE RESTRICT;
```

```sql
PRIMARY KEY (job_id);
```

## Indexes

```sql
CREATE UNIQUE INDEX job_source_payloads_pkey ON directapply_auth.job_source_payloads USING btree (job_id);
```

## Write guards / triggers

None on this object.

## Policies

```json
[
  {
    "policyname": "payload_backend",
    "roles": "{directapply_server}",
    "cmd": "ALL",
    "qual": "true",
    "with_check": "true"
  },
  {
    "policyname": "sync_payload",
    "roles": "{directapply_worker}",
    "cmd": "ALL",
    "qual": "true",
    "with_check": "true"
  }
]
```

## Migration references

- [database/migrations/20261130030000_job_ingestion.sql](../../database/migrations/20261130030000_job_ingestion.sql)
- [database/migrations/20261201020000_synchronization.sql](../../database/migrations/20261201020000_synchronization.sql)
- [database/migrations/20261209030000_job_24h_retention.sql](../../database/migrations/20261209030000_job_24h_retention.sql)
- [database/migrations/20261209040000_remove_saved_jobs.sql](../../database/migrations/20261209040000_remove_saved_jobs.sql)
- [database/migrations/20261210030000_fixed_daily_24h_window.sql](../../database/migrations/20261210030000_fixed_daily_24h_window.sql)

## Referencing modules

- [scripts/final-qa-reconciliation.mjs](../../scripts/final-qa-reconciliation.mjs)
- [scripts/verify-management-upgrade.mjs](../../scripts/verify-management-upgrade.mjs)
- [server/jobs/management-queries.ts](../../server/jobs/management-queries.ts)
- [server/jobs/management-service.ts](../../server/jobs/management-service.ts)
- [server/jobs/management.ts](../../server/jobs/management.ts)
- [server/jobs/repository.ts](../../server/jobs/repository.ts)
- [tests/ingestion.spec.ts](../../tests/ingestion.spec.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
