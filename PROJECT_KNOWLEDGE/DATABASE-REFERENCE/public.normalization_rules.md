# public.normalization_rules

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | text | false | — |
| category | text | false | — |
| name | text | false | — |
| match_type | text | false | — |
| input_pattern | text | false | — |
| normalized_output | jsonb | false | — |
| priority | integer | false | — |
| is_enabled | boolean | false | true |
| description | text | true | — |
| created_by | uuid | true | — |
| created_at | timestamp with time zone | false | now() |
| updated_at | timestamp with time zone | false | now() |

## Constraints and deletion behavior

```sql
CHECK ((category = ANY (ARRAY['title_alias'::text, 'role'::text, 'seniority'::text, 'department_alias'::text, 'team_alias'::text, 'city_alias'::text, 'country_alias'::text, 'region_alias'::text, 'employment'::text, 'contract'::text, 'workplace'::text, 'remote_eligibility'::text])));
```

```sql
FOREIGN KEY (created_by) REFERENCES directapply_auth."user"(id) ON DELETE RESTRICT;
```

```sql
CHECK ((length(description) <= 2000));
```

```sql
CHECK ((id ~ '^[a-z0-9][a-z0-9-]{0,79}$'::text));
```

```sql
CHECK (((length(btrim(input_pattern)) >= 1) AND (length(btrim(input_pattern)) <= 200)));
```

```sql
CHECK ((match_type = ANY (ARRAY['exact'::text, 'phrase'::text, 'word'::text, 'regex'::text])));
```

```sql
CHECK (((length(btrim(name)) >= 1) AND (length(btrim(name)) <= 160)));
```

```sql
CHECK (((jsonb_typeof(normalized_output) = 'object'::text) AND (octet_length((normalized_output)::text) <= 2048)));
```

```sql
PRIMARY KEY (id);
```

```sql
CHECK (((priority >= 0) AND (priority <= 10000)));
```

## Indexes

```sql
CREATE INDEX normalization_rule_order ON public.normalization_rules USING btree (category, is_enabled, priority DESC, id);
```

```sql
CREATE UNIQUE INDEX normalization_rule_pattern ON public.normalization_rules USING btree (category, match_type, lower(input_pattern));
```

```sql
CREATE UNIQUE INDEX normalization_rules_pkey ON public.normalization_rules USING btree (id);
```

## Write guards / triggers

```sql
CREATE TRIGGER normalization_write BEFORE INSERT OR UPDATE ON public.normalization_rules FOR EACH ROW EXECUTE FUNCTION directapply_auth.guard_normalization_write();
```

## Policies

```json
[
  {
    "policyname": "normalization_select",
    "roles": "{directapply_server}",
    "cmd": "SELECT",
    "qual": "true",
    "with_check": null
  },
  {
    "policyname": "normalization_insert",
    "roles": "{directapply_server}",
    "cmd": "INSERT",
    "qual": null,
    "with_check": "true"
  },
  {
    "policyname": "normalization_update",
    "roles": "{directapply_server}",
    "cmd": "UPDATE",
    "qual": "true",
    "with_check": "true"
  },
  {
    "policyname": "sync_read",
    "roles": "{directapply_worker}",
    "cmd": "SELECT",
    "qual": "true",
    "with_check": null
  }
]
```

## Migration references

- [database/migrations/20261130020000_normalization.sql](../../database/migrations/20261130020000_normalization.sql)
- [database/migrations/20261201020000_synchronization.sql](../../database/migrations/20261201020000_synchronization.sql)

## Referencing modules

- [server/normalization/repository.ts](../../server/normalization/repository.ts)
- [server/normalization/seed-db.ts](../../server/normalization/seed-db.ts)
- [tests/normalization-integration.spec.ts](../../tests/normalization-integration.spec.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
