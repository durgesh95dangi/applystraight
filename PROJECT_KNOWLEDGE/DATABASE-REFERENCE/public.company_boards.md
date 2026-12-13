# public.company_boards

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| company_id | uuid | false | — |
| board_name | text | false | — |
| provider | text | false | — |
| board_identifier | text | false | — |
| api_region | text | false | 'global'::text |
| board_url | text | false | — |
| api_url | text | false | — |
| is_enabled | boolean | false | true |
| connection_status | text | false | 'untested'::text |
| last_tested_at | timestamp with time zone | true | — |
| last_successful_test_at | timestamp with time zone | true | — |
| last_error_code | text | true | — |
| last_error_message | text | true | — |
| last_test_job_count | integer | true | — |
| last_http_status | integer | true | — |
| last_response_time_ms | integer | true | — |
| created_by | uuid | false | — |
| created_at | timestamp with time zone | false | now() |
| updated_at | timestamp with time zone | false | now() |
| version | integer | false | 1 |
| created_import_batch_id | uuid | true | — |

## Constraints and deletion behavior

```sql
CHECK ((board_identifier ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$'::text));
```

```sql
CHECK (((length(btrim(board_name)) >= 1) AND (length(btrim(board_name)) <= 200)));
```

```sql
CHECK (((length(board_url) <= 2048) AND (board_url ~ '^https://(boards\.greenhouse\.io|job-boards\.greenhouse\.io|jobs\.lever\.co|jobs\.eu\.lever\.co|jobs\.ashbyhq\.com)/[^[:space:]]+$'::text)));
```

```sql
CHECK (((api_region = 'global'::text) OR ((api_region = 'eu'::text) AND (provider = 'lever'::text))));
```

```sql
CHECK ((api_url =
CASE provider
    WHEN 'greenhouse'::text THEN (('https://boards-api.greenhouse.io/v1/boards/'::text || board_identifier) || '/jobs'::text)
    WHEN 'lever'::text THEN (((('https://'::text ||
    CASE
        WHEN (api_region = 'eu'::text) THEN 'api.eu.lever.co'::text
        ELSE 'api.lever.co'::text
    END) || '/v0/postings/'::text) || board_identifier) || '?mode=json'::text)
    ELSE ('https://api.ashbyhq.com/posting-api/job-board/'::text || board_identifier)
END));
```

```sql
CHECK ((updated_at >= created_at));
```

```sql
CHECK (((connection_status <> 'connected'::text) OR ((last_successful_test_at IS NOT NULL) AND (last_tested_at IS NOT NULL) AND (last_test_job_count IS NOT NULL) AND (last_error_code IS NULL))));
```

```sql
CHECK (((connection_status <> 'failed'::text) OR ((last_tested_at IS NOT NULL) AND (last_error_code IS NOT NULL))));
```

```sql
FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE RESTRICT;
```

```sql
CHECK ((connection_status = ANY (ARRAY['untested'::text, 'connected'::text, 'failed'::text])));
```

```sql
FOREIGN KEY (created_by) REFERENCES directapply_auth."user"(id) ON DELETE RESTRICT;
```

```sql
FOREIGN KEY (created_import_batch_id) REFERENCES company_import_batches(id);
```

```sql
CHECK ((length(last_error_code) <= 80));
```

```sql
CHECK ((length(last_error_message) <= 300));
```

```sql
CHECK (((last_http_status >= 100) AND (last_http_status <= 599)));
```

```sql
CHECK ((last_response_time_ms >= 0));
```

```sql
CHECK ((last_test_job_count >= 0));
```

```sql
PRIMARY KEY (id);
```

```sql
CHECK ((provider = ANY (ARRAY['greenhouse'::text, 'lever'::text, 'ashby'::text])));
```

```sql
CHECK ((version > 0));
```

## Indexes

```sql
CREATE UNIQUE INDEX company_board_relationship ON public.company_boards USING btree (id, company_id, provider);
```

```sql
CREATE INDEX company_boards_company ON public.company_boards USING btree (company_id, created_at DESC, id);
```

```sql
CREATE INDEX company_boards_filter ON public.company_boards USING btree (provider, connection_status, is_enabled);
```

```sql
CREATE UNIQUE INDEX company_boards_identity_key ON public.company_boards USING btree (provider, api_region, lower(board_identifier));
```

```sql
CREATE UNIQUE INDEX company_boards_pkey ON public.company_boards USING btree (id);
```

```sql
CREATE INDEX company_boards_search ON public.company_boards USING gin (board_identifier gin_trgm_ops);
```

```sql
CREATE INDEX company_boards_updated ON public.company_boards USING btree (updated_at DESC, id);
```

## Write guards / triggers

```sql
CREATE TRIGGER board_audit_write AFTER INSERT OR UPDATE ON public.company_boards FOR EACH ROW EXECUTE FUNCTION directapply_auth.audit_board_write();
```

```sql
CREATE TRIGGER board_before_write BEFORE INSERT OR UPDATE ON public.company_boards FOR EACH ROW EXECUTE FUNCTION directapply_auth.board_before_write();
```

```sql
CREATE TRIGGER guard_0_board_import BEFORE INSERT OR UPDATE ON public.company_boards FOR EACH ROW EXECUTE FUNCTION directapply_auth.guard_import_write();
```

```sql
CREATE TRIGGER new_sync_board AFTER INSERT ON public.company_boards FOR EACH ROW EXECUTE FUNCTION directapply_auth.new_sync_board();
```

## Policies

```json
[
  {
    "policyname": "company_boards_server_select",
    "roles": "{directapply_server}",
    "cmd": "SELECT",
    "qual": "true",
    "with_check": null
  },
  {
    "policyname": "company_boards_server_insert",
    "roles": "{directapply_server}",
    "cmd": "INSERT",
    "qual": null,
    "with_check": "true"
  },
  {
    "policyname": "company_boards_server_update",
    "roles": "{directapply_server}",
    "cmd": "UPDATE",
    "qual": "true",
    "with_check": "true"
  },
  {
    "policyname": "sync_board_lock",
    "roles": "{directapply_worker}",
    "cmd": "UPDATE",
    "qual": "true",
    "with_check": "false"
  },
  {
    "policyname": "sync_read",
    "roles": "{directapply_worker}",
    "cmd": "SELECT",
    "qual": "true",
    "with_check": null
  },
  {
    "policyname": "import_board_writes",
    "roles": "{directapply_worker}",
    "cmd": "ALL",
    "qual": "true",
    "with_check": "true"
  }
]
```

## Migration references

- [database/migrations/20261129170000_company_boards.sql](../../database/migrations/20261129170000_company_boards.sql)
- [database/migrations/20261130010000_extraction_activity.sql](../../database/migrations/20261130010000_extraction_activity.sql)
- [database/migrations/20261130030000_job_ingestion.sql](../../database/migrations/20261130030000_job_ingestion.sql)
- [database/migrations/20261201020000_synchronization.sql](../../database/migrations/20261201020000_synchronization.sql)
- [database/migrations/20261202010000_admin_completion.sql](../../database/migrations/20261202010000_admin_completion.sql)
- [database/migrations/20261209010000_ats_providers_expansion.sql](../../database/migrations/20261209010000_ats_providers_expansion.sql)
- [database/migrations/20261210010000_sap_career_sources.sql](../../database/migrations/20261210010000_sap_career_sources.sql)
- [database/migrations/20261210020000_ashby_board_identifiers.sql](../../database/migrations/20261210020000_ashby_board_identifiers.sql)
- [database/migrations/20261210040000_oracle_hexaware.sql](../../database/migrations/20261210040000_oracle_hexaware.sql)
- [database/migrations/20261210050000_capgemini_country_sources.sql](../../database/migrations/20261210050000_capgemini_country_sources.sql)
- [database/migrations/20261210060000_capgemini_us_country_source.sql](../../database/migrations/20261210060000_capgemini_us_country_source.sql)

## Referencing modules

- [scripts/final-qa-development.mjs](../../scripts/final-qa-development.mjs)
- [scripts/final-qa-reconciliation.mjs](../../scripts/final-qa-reconciliation.mjs)
- [scripts/verify-admin-completion.mjs](../../scripts/verify-admin-completion.mjs)
- [scripts/verify-customer.mjs](../../scripts/verify-customer.mjs)
- [scripts/verify-step14-search.mjs](../../scripts/verify-step14-search.mjs)
- [scripts/verify-step15-completion.mjs](../../scripts/verify-step15-completion.mjs)
- [scripts/verify-sync-edges.mjs](../../scripts/verify-sync-edges.mjs)
- [scripts/verify-sync.mjs](../../scripts/verify-sync.mjs)
- [server/admin/repository.ts](../../server/admin/repository.ts)
- [server/ats/repository.ts](../../server/ats/repository.ts)
- [server/companies/repository.ts](../../server/companies/repository.ts)
- [server/imports/repository.ts](../../server/imports/repository.ts)
- [server/imports/worker.ts](../../server/imports/worker.ts)
- [server/jobs/effective.ts](../../server/jobs/effective.ts)
- [server/jobs/management-queries.ts](../../server/jobs/management-queries.ts)
- [server/jobs/queries.ts](../../server/jobs/queries.ts)
- [server/jobs/repository.ts](../../server/jobs/repository.ts)
- [server/jobs/runs.ts](../../server/jobs/runs.ts)
- [server/monitoring/repository.ts](../../server/monitoring/repository.ts)
- [server/sync/repository.ts](../../server/sync/repository.ts)
- [server/sync/service.ts](../../server/sync/service.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)
- [tests/ats.spec.ts](../../tests/ats.spec.ts)
- [tests/qa-phase-4-6.spec.ts](../../tests/qa-phase-4-6.spec.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
