# directapply_auth.verification

Application table in the directapply_auth schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **false**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| identifier | text | false | — |
| value | text | false | — |
| expiresAt | timestamp with time zone | false | — |
| createdAt | timestamp with time zone | false | now() |
| updatedAt | timestamp with time zone | false | now() |

## Constraints and deletion behavior

```sql
PRIMARY KEY (id);
```

## Indexes

```sql
CREATE INDEX verification_identifier_idx ON directapply_auth.verification USING btree (identifier);
```

```sql
CREATE UNIQUE INDEX verification_pkey ON directapply_auth.verification USING btree (id);
```

## Write guards / triggers

None on this object.

## Policies

```json
[]
```

## Migration references

- [database/migrations/20261129140113_better_auth.sql](../../database/migrations/20261129140113_better_auth.sql)

## Referencing modules

Managed through database functions, Better Auth, pg-boss or generated SQL; inspect function definitions.

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
