# directapply_queue.job_dependency

Application table in the directapply_queue schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **false**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| child_name | text | false | — |
| child_id | uuid | false | — |
| parent_name | text | false | — |
| parent_id | uuid | false | — |

## Constraints and deletion behavior

```sql
PRIMARY KEY (child_name, child_id, parent_name, parent_id);
```

## Indexes

```sql
CREATE INDEX job_dep_parent_idx ON directapply_queue.job_dependency USING btree (parent_name, parent_id);
```

```sql
CREATE UNIQUE INDEX job_dependency_pkey ON directapply_queue.job_dependency USING btree (child_name, child_id, parent_name, parent_id);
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
