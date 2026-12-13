# directapply_auth.session

Application table in the directapply_auth schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **false**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| userId | uuid | false | — |
| token | text | false | — |
| expiresAt | timestamp with time zone | false | — |
| ipAddress | text | true | — |
| userAgent | text | true | — |
| createdAt | timestamp with time zone | false | now() |
| updatedAt | timestamp with time zone | false | now() |
| impersonatedBy | text | true | — |

## Constraints and deletion behavior

```sql
PRIMARY KEY (id);
```

```sql
UNIQUE (token);
```

```sql
FOREIGN KEY ("userId") REFERENCES directapply_auth."user"(id) ON DELETE CASCADE;
```

## Indexes

```sql
CREATE UNIQUE INDEX session_pkey ON directapply_auth.session USING btree (id);
```

```sql
CREATE UNIQUE INDEX session_token_key ON directapply_auth.session USING btree (token);
```

```sql
CREATE INDEX "session_userId_idx" ON directapply_auth.session USING btree ("userId");
```

## Write guards / triggers

None on this object.

## Policies

```json
[]
```

## Migration references

- [database/migrations/20261129140113_better_auth.sql](../../database/migrations/20261129140113_better_auth.sql)
- [database/migrations/20261129150000_admin_security.sql](../../database/migrations/20261129150000_admin_security.sql)
- [database/migrations/20261201020000_synchronization.sql](../../database/migrations/20261201020000_synchronization.sql)
- [database/migrations/20261201030000_synchronization_controls.sql](../../database/migrations/20261201030000_synchronization_controls.sql)
- [database/migrations/20261202010000_admin_completion.sql](../../database/migrations/20261202010000_admin_completion.sql)
- [database/migrations/20261206010000_customer_completion.sql](../../database/migrations/20261206010000_customer_completion.sql)

## Referencing modules

- [scripts/final-qa-evidence-scan.mjs](../../scripts/final-qa-evidence-scan.mjs)
- [scripts/qa-persistence.mjs](../../scripts/qa-persistence.mjs)
- [server/admin/repository.ts](../../server/admin/repository.ts)
- [server/authorization.ts](../../server/authorization.ts)
- [tests/admin.spec.ts](../../tests/admin.spec.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
