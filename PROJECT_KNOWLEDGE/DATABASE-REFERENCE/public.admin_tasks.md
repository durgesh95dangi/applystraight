# public.admin_tasks

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| kind | text | false | — |
| batch_id | uuid | true | — |
| board_id | uuid | true | — |
| row_id | uuid | true | — |
| requested_by | uuid | false | — |
| status | text | false | 'pending'::text |
| priority | integer | false | 0 |
| created_at | timestamp with time zone | false | now() |
| enqueued_at | timestamp with time zone | true | — |
| started_at | timestamp with time zone | true | — |
| completed_at | timestamp with time zone | true | — |
| worker_id | uuid | true | — |
| lease_token | uuid | true | — |
| lease_expires_at | timestamp with time zone | true | — |
| attempt | integer | false | 0 |
| cancel_requested | boolean | false | false |
| error_code | text | true | — |
| result | jsonb | false | '{}'::jsonb |

## Constraints and deletion behavior

```sql
FOREIGN KEY (batch_id) REFERENCES company_import_batches(id);
```

```sql
FOREIGN KEY (board_id) REFERENCES company_boards(id);
```

```sql
CHECK ((kind = ANY (ARRAY['company_validate'::text, 'company_import'::text, 'connection_verify'::text])));
```

```sql
PRIMARY KEY (id);
```

```sql
FOREIGN KEY (requested_by) REFERENCES directapply_auth."user"(id);
```

```sql
FOREIGN KEY (row_id) REFERENCES company_import_rows(id) ON DELETE SET NULL;
```

```sql
CHECK ((status = ANY (ARRAY['pending'::text, 'running'::text, 'retry'::text, 'completed'::text, 'failed'::text, 'cancelled'::text])));
```

```sql
FOREIGN KEY (worker_id) REFERENCES sync_workers(id);
```

## Indexes

```sql
CREATE INDEX admin_task_batch ON public.admin_tasks USING btree (batch_id, kind, status);
```

```sql
CREATE UNIQUE INDEX admin_task_batch_active ON public.admin_tasks USING btree (batch_id, kind) WHERE ((status = ANY (ARRAY['pending'::text, 'running'::text, 'retry'::text])) AND (kind <> 'connection_verify'::text));
```

```sql
CREATE UNIQUE INDEX admin_task_board_active ON public.admin_tasks USING btree (board_id) WHERE ((status = ANY (ARRAY['pending'::text, 'running'::text, 'retry'::text])) AND (kind = 'connection_verify'::text));
```

```sql
CREATE INDEX admin_task_queue ON public.admin_tasks USING btree (status, created_at, id);
```

```sql
CREATE UNIQUE INDEX admin_tasks_pkey ON public.admin_tasks USING btree (id);
```

## Write guards / triggers

None on this object.

## Policies

```json
[
  {
    "policyname": "admin_backend",
    "roles": "{directapply_server,directapply_worker}",
    "cmd": "ALL",
    "qual": "true",
    "with_check": "true"
  }
]
```

## Migration references

- [database/migrations/20261202010000_admin_completion.sql](../../database/migrations/20261202010000_admin_completion.sql)

## Referencing modules

- [scripts/sync-health.mjs](../../scripts/sync-health.mjs)
- [scripts/verify-admin-completion.mjs](../../scripts/verify-admin-completion.mjs)
- [server/imports/repository.ts](../../server/imports/repository.ts)
- [server/imports/worker.ts](../../server/imports/worker.ts)
- [server/monitoring/repository.ts](../../server/monitoring/repository.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)
- [tests/admin-completion.spec.ts](../../tests/admin-completion.spec.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
