# public.job_duplicate_candidates

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| job_id | uuid | false | — |
| candidate_job_id | uuid | false | — |
| match_score | integer | false | — |
| matched_signals | text[] | false | — |
| detection_rule_version | text | false | — |
| review_status | text | false | 'pending'::text |
| detected_at | timestamp with time zone | false | now() |
| reviewed_at | timestamp with time zone | true | — |
| reviewed_by | uuid | true | — |
| canonical_job_id | uuid | true | — |
| version | integer | false | 1 |
| review_reason | text | true | — |

## Constraints and deletion behavior

```sql
FOREIGN KEY (candidate_job_id) REFERENCES jobs(id) ON DELETE RESTRICT;
```

```sql
FOREIGN KEY (canonical_job_id) REFERENCES jobs(id) ON DELETE RESTRICT;
```

```sql
CHECK ((job_id < candidate_job_id));
```

```sql
UNIQUE (job_id, candidate_job_id);
```

```sql
FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE RESTRICT;
```

```sql
CHECK (((match_score >= 0) AND (match_score <= 100)));
```

```sql
PRIMARY KEY (id);
```

```sql
CHECK ((length(review_reason) <= 1000));
```

```sql
CHECK ((review_status = ANY (ARRAY['pending'::text, 'confirmed'::text, 'dismissed'::text])));
```

```sql
FOREIGN KEY (reviewed_by) REFERENCES directapply_auth."user"(id) ON DELETE RESTRICT;
```

## Indexes

```sql
CREATE INDEX duplicate_review_status ON public.job_duplicate_candidates USING btree (review_status, detected_at DESC);
```

```sql
CREATE UNIQUE INDEX job_duplicate_candidates_job_id_candidate_job_id_key ON public.job_duplicate_candidates USING btree (job_id, candidate_job_id);
```

```sql
CREATE UNIQUE INDEX job_duplicate_candidates_pkey ON public.job_duplicate_candidates USING btree (id);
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
- [database/migrations/20261130040000_job_management.sql](../../database/migrations/20261130040000_job_management.sql)
- [database/migrations/20261201020000_synchronization.sql](../../database/migrations/20261201020000_synchronization.sql)
- [database/migrations/20261209030000_job_24h_retention.sql](../../database/migrations/20261209030000_job_24h_retention.sql)
- [database/migrations/20261209040000_remove_saved_jobs.sql](../../database/migrations/20261209040000_remove_saved_jobs.sql)
- [database/migrations/20261210030000_fixed_daily_24h_window.sql](../../database/migrations/20261210030000_fixed_daily_24h_window.sql)

## Referencing modules

- [server/jobs/duplicate-management.ts](../../server/jobs/duplicate-management.ts)
- [server/jobs/effective.ts](../../server/jobs/effective.ts)
- [server/jobs/management-queries.ts](../../server/jobs/management-queries.ts)
- [server/jobs/repository.ts](../../server/jobs/repository.ts)
- [server/monitoring/repository.ts](../../server/monitoring/repository.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
