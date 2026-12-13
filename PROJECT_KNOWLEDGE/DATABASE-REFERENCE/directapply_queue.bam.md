# directapply_queue.bam

Application table in the directapply_queue schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **false**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| name | text | false | — |
| version | integer | false | — |
| status | text | false | 'pending'::text |
| queue | text | true | — |
| table_name | text | false | — |
| command | text | false | — |
| error | text | true | — |
| created_on | timestamp with time zone | false | clock_timestamp() |
| started_on | timestamp with time zone | true | — |
| completed_on | timestamp with time zone | true | — |

## Constraints and deletion behavior

```sql
PRIMARY KEY (id);
```

## Indexes

```sql
CREATE UNIQUE INDEX bam_pkey ON directapply_queue.bam USING btree (id);
```

## Write guards / triggers

None on this object.

## Policies

```json
[]
```

## Migration references

- [database/migrations/20261209010000_ats_providers_expansion.sql](../../database/migrations/20261209010000_ats_providers_expansion.sql)
- [database/migrations/20261210010000_sap_career_sources.sql](../../database/migrations/20261210010000_sap_career_sources.sql)
- [database/migrations/20261210020000_ashby_board_identifiers.sql](../../database/migrations/20261210020000_ashby_board_identifiers.sql)

## Referencing modules

Managed through database functions, Better Auth, pg-boss or generated SQL; inspect function definitions.

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
