# public.job_review_issues

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| job_id | uuid | false | — |
| issue_key | text | false | — |
| severity | text | false | — |
| message | text | false | — |
| signature | text | false | — |
| status | text | false | 'open'::text |
| reason | text | true | — |
| reviewed_by | uuid | true | — |
| reviewed_at | timestamp with time zone | true | — |
| created_at | timestamp with time zone | false | clock_timestamp() |
| updated_at | timestamp with time zone | false | clock_timestamp() |

## Constraints and deletion behavior

```sql
FOREIGN KEY (job_id) REFERENCES jobs(id);
```

```sql
UNIQUE (job_id, issue_key);
```

```sql
PRIMARY KEY (id);
```

```sql
CHECK ((length(reason) <= 1000));
```

```sql
FOREIGN KEY (reviewed_by) REFERENCES directapply_auth."user"(id);
```

```sql
CHECK ((severity = ANY (ARRAY['blocking'::text, 'warning'::text])));
```

```sql
CHECK ((status = ANY (ARRAY['open'::text, 'resolved'::text, 'dismissed'::text])));
```

## Indexes

```sql
CREATE INDEX job_review_blocking_open_idx ON public.job_review_issues USING btree (job_id) WHERE ((severity = 'blocking'::text) AND (status = 'open'::text));
```

```sql
CREATE UNIQUE INDEX job_review_issues_job_id_issue_key_key ON public.job_review_issues USING btree (job_id, issue_key);
```

```sql
CREATE UNIQUE INDEX job_review_issues_pkey ON public.job_review_issues USING btree (id);
```

```sql
CREATE INDEX job_review_queue ON public.job_review_issues USING btree (status, severity, job_id);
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
- [database/migrations/20261209030000_job_24h_retention.sql](../../database/migrations/20261209030000_job_24h_retention.sql)
- [database/migrations/20261209040000_remove_saved_jobs.sql](../../database/migrations/20261209040000_remove_saved_jobs.sql)
- [database/migrations/20261210030000_fixed_daily_24h_window.sql](../../database/migrations/20261210030000_fixed_daily_24h_window.sql)

## Referencing modules

- [scripts/verify-step14-search.mjs](../../scripts/verify-step14-search.mjs)
- [server/customer/eligibility.ts](../../server/customer/eligibility.ts)
- [server/jobs/effective.ts](../../server/jobs/effective.ts)
- [server/jobs/management-queries.ts](../../server/jobs/management-queries.ts)
- [server/jobs/management.ts](../../server/jobs/management.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
