# public.company_import_rows

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| batch_id | uuid | false | — |
| row_number | integer | false | — |
| source_values | jsonb | false | — |
| validated_input | jsonb | true | — |
| domain_key | text | true | — |
| board_key | text | true | — |
| identity_hash | text | true | — |
| company_id | uuid | true | — |
| board_id | uuid | true | — |
| validation_status | text | false | 'pending'::text |
| processing_status | text | false | 'pending'::text |
| is_excluded | boolean | false | false |
| company_action | text | true | — |
| board_action | text | true | — |
| error_code | text | true | — |
| error_message | text | true | — |
| warnings | jsonb | false | '[]'::jsonb |
| processed_at | timestamp with time zone | true | — |

## Constraints and deletion behavior

```sql
FOREIGN KEY (batch_id) REFERENCES company_import_batches(id);
```

```sql
UNIQUE (batch_id, row_number);
```

```sql
FOREIGN KEY (board_id) REFERENCES company_boards(id);
```

```sql
FOREIGN KEY (company_id) REFERENCES companies(id);
```

```sql
PRIMARY KEY (id);
```

```sql
CHECK ((processing_status = ANY (ARRAY['pending'::text, 'completed'::text, 'skipped'::text, 'failed'::text, 'excluded'::text])));
```

```sql
CHECK ((octet_length((source_values)::text) <= 262144));
```

```sql
CHECK ((validation_status = ANY (ARRAY['pending'::text, 'valid'::text, 'invalid'::text, 'duplicate'::text, 'conflict'::text])));
```

## Indexes

```sql
CREATE UNIQUE INDEX company_import_rows_batch_id_row_number_key ON public.company_import_rows USING btree (batch_id, row_number);
```

```sql
CREATE UNIQUE INDEX company_import_rows_pkey ON public.company_import_rows USING btree (id);
```

```sql
CREATE INDEX import_row_identity ON public.company_import_rows USING btree (batch_id, identity_hash);
```

```sql
CREATE INDEX import_row_progress ON public.company_import_rows USING btree (batch_id, processing_status, row_number);
```

```sql
CREATE INDEX import_row_validation ON public.company_import_rows USING btree (batch_id, validation_status, row_number);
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
- [server/imports/repository.ts](../../server/imports/repository.ts)
- [server/imports/worker.ts](../../server/imports/worker.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
