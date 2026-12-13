# directapply_auth.rateLimit

Application table in the directapply_auth schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **false**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| key | text | false | — |
| count | integer | false | — |
| lastRequest | bigint | false | — |

## Constraints and deletion behavior

```sql
UNIQUE (key);
```

```sql
PRIMARY KEY (id);
```

## Indexes

```sql
CREATE UNIQUE INDEX "rateLimit_key_key" ON directapply_auth."rateLimit" USING btree (key);
```

```sql
CREATE UNIQUE INDEX "rateLimit_pkey" ON directapply_auth."rateLimit" USING btree (id);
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

- [scripts/final-qa-load.mjs](../../scripts/final-qa-load.mjs)
- [scripts/test-worker.mjs](../../scripts/test-worker.mjs)
- [scripts/verify-ingestion.mjs](../../scripts/verify-ingestion.mjs)
- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [scripts/verify-providers.mjs](../../scripts/verify-providers.mjs)
- [server/admin/service.ts](../../server/admin/service.ts)
- [server/ats/extraction/service.ts](../../server/ats/extraction/service.ts)
- [server/ats/repository.ts](../../server/ats/repository.ts)
- [server/customer/public-service.ts](../../server/customer/public-service.ts)
- [server/jobs/management-service.ts](../../server/jobs/management-service.ts)
- [server/jobs/runs.ts](../../server/jobs/runs.ts)
- [server/normalization/service.ts](../../server/normalization/service.ts)
- [server/sync/service.ts](../../server/sync/service.ts)
- [tests/admin-completion.spec.ts](../../tests/admin-completion.spec.ts)
- [tests/admin-foundation.spec.ts](../../tests/admin-foundation.spec.ts)
- [tests/admin.spec.ts](../../tests/admin.spec.ts)
- [tests/ats.spec.ts](../../tests/ats.spec.ts)
- [tests/companies.spec.ts](../../tests/companies.spec.ts)
- [tests/customer-completion.spec.ts](../../tests/customer-completion.spec.ts)
- [tests/customer-discovery.spec.ts](../../tests/customer-discovery.spec.ts)
- [tests/customer.spec.ts](../../tests/customer.spec.ts)
- [tests/desktop-admin.spec.ts](../../tests/desktop-admin.spec.ts)
- [tests/ingestion.spec.ts](../../tests/ingestion.spec.ts)
- [tests/intelligence.spec.ts](../../tests/intelligence.spec.ts)
- [tests/job-management.spec.ts](../../tests/job-management.spec.ts)
- [tests/normalization-integration.spec.ts](../../tests/normalization-integration.spec.ts)
- [tests/providers.spec.ts](../../tests/providers.spec.ts)
- [tests/qa-phase-4-6.spec.ts](../../tests/qa-phase-4-6.spec.ts)
- [tests/qa-security.spec.ts](../../tests/qa-security.spec.ts)
- [tests/synchronization.spec.ts](../../tests/synchronization.spec.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
