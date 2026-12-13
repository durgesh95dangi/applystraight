# server/intelligence/merge.ts

Implementation module in server/intelligence.

Source: [server/intelligence/merge.ts](../../server/intelligence/merge.ts). Snapshot SHA-256: `0395109381c6c648df96dee4fa2b0d41c5e4a4bf350b25dbf39e3ae1c37c8526`.

## Exports

- `mergeIntelligence`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| mergeIntelligence | 10 | `export async function mergeIntelligence( pool: Pool, kind: "roles" \| "skills", source: string, target: string, actor: string, version: unknown, )` |
| replace | 177 | `value: unknown` |

## Direct dependencies

- `pg`
- `node:crypto`
- [server/intelligence/engine.ts](../../server/intelligence/engine.ts)
- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)

## Importing modules

- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [server/intelligence/service.ts](../../server/intelligence/service.ts)

## Literal SQL and API references

- `public.classification_overrides`
- `public.classification_rules`
- `public.classification_tasks`
- `public.job_role_mappings`
- `public.job_skills`
- `public.role_aliases`
- `public.role_relationships`
- `public.role_skills`
- `public.skill_aliases`



## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
