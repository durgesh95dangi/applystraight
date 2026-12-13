# directapply_queue.subscription

Application table in the directapply_queue schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **false**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| event | text | false | — |
| name | text | false | — |
| created_on | timestamp with time zone | false | now() |
| updated_on | timestamp with time zone | false | now() |

## Constraints and deletion behavior

```sql
FOREIGN KEY (name) REFERENCES directapply_queue.queue(name) ON DELETE CASCADE;
```

```sql
PRIMARY KEY (event, name);
```

## Indexes

```sql
CREATE UNIQUE INDEX subscription_pkey ON directapply_queue.subscription USING btree (event, name);
```

## Write guards / triggers

None on this object.

## Policies

```json
[]
```

## Migration references

pg-boss construction plans in scripts/migrate.mjs create queue internals.

## Referencing modules

Managed through database functions, Better Auth, pg-boss or generated SQL; inspect function definitions.

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
