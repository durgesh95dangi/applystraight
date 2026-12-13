# public.job_reports

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| job_id | uuid | false | — |
| reported_by_user_id | uuid | true | — |
| reporter_key | text | true | — |
| reason | text | false | — |
| description | text | true | — |
| status | text | false | 'pending'::text |
| created_at | timestamp with time zone | false | clock_timestamp() |
| reviewed_at | timestamp with time zone | true | — |
| reviewed_by | uuid | true | — |
| resolution_notes | text | true | — |
| version | integer | false | 1 |

## Constraints and deletion behavior

```sql
CHECK (((description IS NULL) OR (length(btrim(description)) <= 1000)));
```

```sql
FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE;
```

```sql
PRIMARY KEY (id);
```

```sql
CHECK ((reason = ANY (ARRAY['expired'::text, 'broken_link'::text, 'incorrect_location'::text, 'incorrect_information'::text, 'duplicate'::text, 'suspicious'::text, 'other'::text])));
```

```sql
FOREIGN KEY (reported_by_user_id) REFERENCES directapply_auth."user"(id) ON DELETE SET NULL;
```

```sql
CHECK (((reporter_key IS NULL) OR (length(reporter_key) <= 64)));
```

```sql
CHECK (((resolution_notes IS NULL) OR (length(btrim(resolution_notes)) <= 1000)));
```

```sql
FOREIGN KEY (reviewed_by) REFERENCES directapply_auth."user"(id) ON DELETE RESTRICT;
```

```sql
CHECK ((status = ANY (ARRAY['pending'::text, 'under_review'::text, 'resolved'::text, 'dismissed'::text])));
```

```sql
CHECK ((version > 0));
```

## Indexes

```sql
CREATE UNIQUE INDEX job_reports_guest_open_uniq ON public.job_reports USING btree (job_id, reporter_key) WHERE ((reported_by_user_id IS NULL) AND (reporter_key IS NOT NULL) AND (status = ANY (ARRAY['pending'::text, 'under_review'::text])));
```

```sql
CREATE INDEX job_reports_job_created_idx ON public.job_reports USING btree (job_id, created_at DESC);
```

```sql
CREATE UNIQUE INDEX job_reports_pkey ON public.job_reports USING btree (id);
```

```sql
CREATE INDEX job_reports_status_created_idx ON public.job_reports USING btree (status, created_at DESC, id DESC);
```

```sql
CREATE UNIQUE INDEX job_reports_user_open_uniq ON public.job_reports USING btree (job_id, reported_by_user_id) WHERE ((reported_by_user_id IS NOT NULL) AND (status = ANY (ARRAY['pending'::text, 'under_review'::text])));
```

## Write guards / triggers

```sql
CREATE TRIGGER job_reports_write_guard BEFORE INSERT OR UPDATE ON public.job_reports FOR EACH ROW EXECUTE FUNCTION directapply_auth.guard_job_report_write();
```

## Policies

```json
[
  {
    "policyname": "job_reports_server_update",
    "roles": "{directapply_server}",
    "cmd": "UPDATE",
    "qual": "true",
    "with_check": "true"
  },
  {
    "policyname": "job_reports_server_select",
    "roles": "{directapply_server}",
    "cmd": "SELECT",
    "qual": "true",
    "with_check": null
  },
  {
    "policyname": "job_reports_server_insert",
    "roles": "{directapply_server}",
    "cmd": "INSERT",
    "qual": null,
    "with_check": "true"
  }
]
```

## Migration references

- [database/migrations/20261206010000_customer_completion.sql](../../database/migrations/20261206010000_customer_completion.sql)
- [database/migrations/20261209030000_job_24h_retention.sql](../../database/migrations/20261209030000_job_24h_retention.sql)
- [database/migrations/20261209040000_remove_saved_jobs.sql](../../database/migrations/20261209040000_remove_saved_jobs.sql)
- [database/migrations/20261210030000_fixed_daily_24h_window.sql](../../database/migrations/20261210030000_fixed_daily_24h_window.sql)

## Referencing modules

- [server/customer/job-detail.ts](../../server/customer/job-detail.ts)
- [server/jobs/management-reports.ts](../../server/jobs/management-reports.ts)
- [tests/customer-completion.spec.ts](../../tests/customer-completion.spec.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
