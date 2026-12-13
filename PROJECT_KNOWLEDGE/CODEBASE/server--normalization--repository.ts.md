# server/normalization/repository.ts

Implementation module in server/normalization.

Source: [server/normalization/repository.ts](../../server/normalization/repository.ts). Snapshot SHA-256: `837837bdfeb092b4c757788f3f0b7d4dffc3132a1a3cd5a288bed39a3989d10b`.

## Exports

- `createNormalizationRepository`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| latest | 20 | `async function latest( client: Pick&lt;PoolClient, "query">, ): Promise&lt;RuleSnapshot>` |
| text | 34 | `function text(value: unknown, max: number, required = true)` |
| createNormalizationRepository | 49 | `export function createNormalizationRepository(pool: Pool)` |
| configuration | 50 | `async function configuration(): Promise&lt;NormalizationConfiguration>` |
| version | 75 | `async function version(version: number)` |
| write | 96 | `async function write( kind: Kind, body: Record&lt;string, unknown>, actor: string, id?: string, )` |

## Direct dependencies

- `node:crypto`
- `pg`
- [src/shared/normalization.ts](../../src/shared/normalization.ts)
- [server/normalization/rules.ts](../../server/normalization/rules.ts)
- [server/normalization/locations.ts](../../server/normalization/locations.ts)
- [server/normalization/seeds.ts](../../server/normalization/seeds.ts)

## Importing modules

- [scripts/final-qa-load.mjs](../../scripts/final-qa-load.mjs)
- [scripts/final-qa-reconciliation.mjs](../../scripts/final-qa-reconciliation.mjs)
- [scripts/final-qa-source-samples.mjs](../../scripts/final-qa-source-samples.mjs)
- [scripts/verify-ingestion.mjs](../../scripts/verify-ingestion.mjs)
- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [scripts/verify-management-upgrade.mjs](../../scripts/verify-management-upgrade.mjs)
- [scripts/verify-providers.mjs](../../scripts/verify-providers.mjs)
- [server/jobs/management.ts](../../server/jobs/management.ts)
- [server/jobs/service.ts](../../server/jobs/service.ts)
- [server/normalization/service.ts](../../server/normalization/service.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)
- [tests/ingestion.spec.ts](../../tests/ingestion.spec.ts)
- [tests/providers.spec.ts](../../tests/providers.spec.ts)

## Literal SQL and API references

- `directapply_auth.security_audit_log`
- `public.classification_settings`
- `public.job_categories`
- `public.job_roles`
- `public.normalization_rule_versions`
- `public.normalization_rules`



## Validation and errors



Error identifiers: CONFIGURATION_LIMIT, INVALID_CATEGORY, INVALID_ID, INVALID_INPUT, INVALID_OUTPUT, INVALID_VERSION, NOT_FOUND, STALE_VERSION, VERSION_NOT_FOUND
