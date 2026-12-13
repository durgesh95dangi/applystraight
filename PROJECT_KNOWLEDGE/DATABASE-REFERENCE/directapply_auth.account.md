# directapply_auth.account

Application table in the directapply_auth schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **false**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| userId | uuid | false | — |
| accountId | text | false | — |
| providerId | text | false | — |
| password | text | true | — |
| accessToken | text | true | — |
| refreshToken | text | true | — |
| idToken | text | true | — |
| accessTokenExpiresAt | timestamp with time zone | true | — |
| refreshTokenExpiresAt | timestamp with time zone | true | — |
| scope | text | true | — |
| createdAt | timestamp with time zone | false | now() |
| updatedAt | timestamp with time zone | false | now() |

## Constraints and deletion behavior

```sql
PRIMARY KEY (id);
```

```sql
UNIQUE ("providerId", "accountId");
```

```sql
FOREIGN KEY ("userId") REFERENCES directapply_auth."user"(id) ON DELETE CASCADE;
```

## Indexes

```sql
CREATE UNIQUE INDEX account_pkey ON directapply_auth.account USING btree (id);
```

```sql
CREATE UNIQUE INDEX "account_providerId_accountId_key" ON directapply_auth.account USING btree ("providerId", "accountId");
```

```sql
CREATE INDEX "account_userId_idx" ON directapply_auth.account USING btree ("userId");
```

## Write guards / triggers

None on this object.

## Policies

```json
[]
```

## Migration references

- [database/migrations/20261129140113_better_auth.sql](../../database/migrations/20261129140113_better_auth.sql)
- [database/migrations/20261209010000_ats_providers_expansion.sql](../../database/migrations/20261209010000_ats_providers_expansion.sql)
- [database/migrations/20261210010000_sap_career_sources.sql](../../database/migrations/20261210010000_sap_career_sources.sql)
- [database/migrations/20261210020000_ashby_board_identifiers.sql](../../database/migrations/20261210020000_ashby_board_identifiers.sql)

## Referencing modules

- [tests/qa-security.spec.ts](../../tests/qa-security.spec.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
