# directapply_auth.security_audit_log

Application table in the directapply_auth schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| created_at | timestamp with time zone | false | now() |
| event | text | false | — |
| outcome | text | false | — |
| actor_id | uuid | true | — |
| target_id | uuid | true | — |
| database_actor | text | false | SESSION_USER |
| old_role | text | true | — |
| new_role | text | true | — |
| actor_type | text | false | 'administrator'::text |
| entity_type | text | true | — |
| changed_fields | text[] | false | '{}'::text[] |
| previous_values | jsonb | false | '{}'::jsonb |
| new_values | jsonb | false | '{}'::jsonb |
| reason | text | true | — |
| correlation_id | uuid | true | — |

## Constraints and deletion behavior

```sql
CHECK ((((octet_length((previous_values)::text) + octet_length((new_values)::text)) <= 16000) AND (length(reason) <= 1000)));
```

```sql
CHECK ((actor_type = ANY (ARRAY['administrator'::text, 'system'::text])));
```

```sql
CHECK (((length(event) >= 1) AND (length(event) <= 80)));
```

```sql
CHECK ((outcome = ANY (ARRAY['success'::text, 'denied'::text, 'failure'::text])));
```

```sql
PRIMARY KEY (id);
```

## Indexes

```sql
CREATE INDEX security_audit_created_at ON directapply_auth.security_audit_log USING btree (created_at);
```

```sql
CREATE INDEX security_audit_extraction_activity ON directapply_auth.security_audit_log USING btree (created_at DESC, id) WHERE (event = ANY (ARRAY['ats.extraction_success'::text, 'ats.extraction_partial'::text, 'ats.extraction_failed'::text]));
```

```sql
CREATE UNIQUE INDEX security_audit_log_pkey ON directapply_auth.security_audit_log USING btree (id);
```

## Write guards / triggers

```sql
CREATE TRIGGER enrich_audit_event BEFORE INSERT ON directapply_auth.security_audit_log FOR EACH ROW EXECUTE FUNCTION directapply_auth.enrich_audit_event();
```

## Policies

```json
[
  {
    "policyname": "audit_server_insert",
    "roles": "{directapply_server}",
    "cmd": "INSERT",
    "qual": null,
    "with_check": "true"
  },
  {
    "policyname": "sync_audit",
    "roles": "{directapply_worker}",
    "cmd": "INSERT",
    "qual": null,
    "with_check": "true"
  }
]
```

## Migration references

- [database/migrations/20261129150000_admin_security.sql](../../database/migrations/20261129150000_admin_security.sql)
- [database/migrations/20261129160000_companies.sql](../../database/migrations/20261129160000_companies.sql)
- [database/migrations/20261129170000_company_boards.sql](../../database/migrations/20261129170000_company_boards.sql)
- [database/migrations/20261130010000_extraction_activity.sql](../../database/migrations/20261130010000_extraction_activity.sql)
- [database/migrations/20261201020000_synchronization.sql](../../database/migrations/20261201020000_synchronization.sql)
- [database/migrations/20261202010000_admin_completion.sql](../../database/migrations/20261202010000_admin_completion.sql)
- [database/migrations/20261202020000_admin_audit_sync.sql](../../database/migrations/20261202020000_admin_audit_sync.sql)
- [database/migrations/20261204030000_company_default_schedule.sql](../../database/migrations/20261204030000_company_default_schedule.sql)

## Referencing modules

- [scripts/verify-admin-completion.mjs](../../scripts/verify-admin-completion.mjs)
- [server/imports/repository.ts](../../server/imports/repository.ts)
- [server/jobs/runs.ts](../../server/jobs/runs.ts)
- [server/normalization/repository.ts](../../server/normalization/repository.ts)
- [server/security.ts](../../server/security.ts)
- [tests/admin.spec.ts](../../tests/admin.spec.ts)
- [tests/ats.spec.ts](../../tests/ats.spec.ts)
- [tests/companies.spec.ts](../../tests/companies.spec.ts)
- [tests/normalization-integration.spec.ts](../../tests/normalization-integration.spec.ts)
- [tests/synchronization.spec.ts](../../tests/synchronization.spec.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
