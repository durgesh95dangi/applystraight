# public.company_import_batches

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| filename | text | false | — |
| status | text | false | 'uploaded'::text |
| version | integer | false | 1 |
| total_rows | integer | false | — |
| valid_rows | integer | false | 0 |
| invalid_rows | integer | false | 0 |
| processed_rows | integer | false | 0 |
| companies_created | integer | false | 0 |
| companies_updated | integer | false | 0 |
| companies_reused | integer | false | 0 |
| boards_created | integer | false | 0 |
| boards_reused | integer | false | 0 |
| skipped_rows | integer | false | 0 |
| failed_rows | integer | false | 0 |
| headers | jsonb | false | — |
| column_mapping | jsonb | false | '{}'::jsonb |
| import_configuration | jsonb | false | '{}'::jsonb |
| created_by | uuid | false | — |
| created_at | timestamp with time zone | false | now() |
| confirmed_at | timestamp with time zone | true | — |
| started_at | timestamp with time zone | true | — |
| completed_at | timestamp with time zone | true | — |
| cancel_requested | boolean | false | false |
| error_summary | text | true | — |
| parse_ms | integer | true | — |
| validation_ms | integer | true | — |
| duplicate_ms | integer | true | — |

## Constraints and deletion behavior

```sql
FOREIGN KEY (created_by) REFERENCES directapply_auth."user"(id);
```

```sql
CHECK ((length(filename) <= 200));
```

```sql
PRIMARY KEY (id);
```

```sql
CHECK ((status = ANY (ARRAY['uploaded'::text, 'validating'::text, 'preview'::text, 'pending'::text, 'running'::text, 'completed'::text, 'partial'::text, 'failed'::text, 'cancelled'::text, 'expired'::text])));
```

```sql
CHECK (((total_rows >= 1) AND (total_rows <= 10000)));
```

## Indexes

```sql
CREATE UNIQUE INDEX company_import_batches_pkey ON public.company_import_batches USING btree (id);
```

```sql
CREATE INDEX import_batch_history ON public.company_import_batches USING btree (created_at DESC, id);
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

- [scripts/verify-admin-completion.mjs](../../scripts/verify-admin-completion.mjs)
- [server/companies.ts](../../server/companies.ts)
- [server/imports/repository.ts](../../server/imports/repository.ts)
- [server/imports/worker.ts](../../server/imports/worker.ts)
- [server/monitoring/repository.ts](../../server/monitoring/repository.ts)
- [tests/admin-completion.spec.ts](../../tests/admin-completion.spec.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
