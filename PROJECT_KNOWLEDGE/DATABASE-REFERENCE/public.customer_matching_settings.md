# public.customer_matching_settings

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | boolean | false | true |
| version | integer | false | 1 |
| weights | jsonb | false | '{"role_weight": 40, "freshness_3d": 4, "freshness_7d": 3, "freshness_14d": 2, "freshness_24h": 5, "freshness_30d": 1, "location_weight": 25, "freshness_weight": 5, "workplace_weight": 15, "employment_weight": 10, "experience_weight": 5, "family_role_factor": 0.55, "custom_title_factor": 0.85, "related_role_factor": 0.7, "category_role_factor": 0.35, "min_recommendation_score": 25}'::jsonb |
| updated_by | uuid | true | — |
| updated_at | timestamp with time zone | false | now() |

## Constraints and deletion behavior

```sql
CHECK (id);
```

```sql
PRIMARY KEY (id);
```

```sql
FOREIGN KEY (updated_by) REFERENCES directapply_auth."user"(id) ON DELETE RESTRICT;
```

```sql
CHECK ((version > 0));
```

## Indexes

```sql
CREATE UNIQUE INDEX customer_matching_settings_pkey ON public.customer_matching_settings USING btree (id);
```

## Write guards / triggers

```sql
CREATE TRIGGER customer_matching_settings_write BEFORE UPDATE ON public.customer_matching_settings FOR EACH ROW EXECUTE FUNCTION directapply_auth.guard_customer_matching_settings_write();
```

## Policies

```json
[
  {
    "policyname": "customer_matching_settings_read",
    "roles": "{directapply_server}",
    "cmd": "SELECT",
    "qual": "true",
    "with_check": null
  },
  {
    "policyname": "customer_matching_settings_update",
    "roles": "{directapply_server}",
    "cmd": "UPDATE",
    "qual": "true",
    "with_check": "true"
  }
]
```

## Migration references

- [database/migrations/20261205030000_customer_search.sql](../../database/migrations/20261205030000_customer_search.sql)

## Referencing modules

- [server/customer/matching.ts](../../server/customer/matching.ts)
- [server/intelligence/service.ts](../../server/intelligence/service.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
