# server/intelligence/seed-db.ts

Implementation module in server/intelligence.

Source: [server/intelligence/seed-db.ts](../../server/intelligence/seed-db.ts). Snapshot SHA-256: `62d0f653669deef0b29a6499a5319bf3c808dbe4e394fd0fd80c3855d00d32c2`.

## Exports

- `seedIntelligence`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| seedIntelligence | 10 | `export async function seedIntelligence(db: PoolClient)` |

## Direct dependencies

- `pg`
- [server/intelligence/seeds.ts](../../server/intelligence/seeds.ts)
- [server/normalization/seeds.ts](../../server/normalization/seeds.ts)
- [server/intelligence/engine.ts](../../server/intelligence/engine.ts)

## Importing modules

- [scripts/migrate.mjs](../../scripts/migrate.mjs)
- [scripts/seed-intelligence.mjs](../../scripts/seed-intelligence.mjs)
- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)

## Literal SQL and API references

- `public.classification_logs`
- `public.classification_rules`
- `public.classification_settings`
- `public.job_categories`
- `public.job_roles`
- `public.normalization_rule_versions`
- `public.role_aliases`
- `public.role_families`
- `public.role_relationships`
- `public.role_skills`
- `public.skill_aliases`
- `public.skill_categories`
- `public.skills`



## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
