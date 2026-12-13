# server/normalization/seed-db.ts

Implementation module in server/normalization.

Source: [server/normalization/seed-db.ts](../../server/normalization/seed-db.ts). Snapshot SHA-256: `e7e369f0c0aa9b910ebfcaa5e7411f6e95845a99db0887e6e0c5607c207315b0`.

## Exports

- `seedNormalization`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| seedNormalization | 3 | `export async function seedNormalization(client: PoolClient)` |

## Direct dependencies

- `pg`
- [server/normalization/seeds.ts](../../server/normalization/seeds.ts)

## Importing modules

- [scripts/migrate.mjs](../../scripts/migrate.mjs)
- [scripts/verify-management-upgrade.mjs](../../scripts/verify-management-upgrade.mjs)
- [tests/normalization-integration.spec.ts](../../tests/normalization-integration.spec.ts)

## Literal SQL and API references

- `directapply_auth.guard_normalization_write`
- `public.job_categories`
- `public.job_roles`
- `public.normalization_rule_versions`
- `public.normalization_rules`



## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
