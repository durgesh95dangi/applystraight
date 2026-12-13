# server/intelligence/engine.ts

Role taxonomy, skills, classification and protected corrections.

Source: [server/intelligence/engine.ts](../../server/intelligence/engine.ts). Snapshot SHA-256: `60760d520fbb156660ec2fb26268ac9c2bc54d2dcebdbb1e539e412a9726455c`.

## Exports

- `normalizedText`
- `normalizeTitle`
- `phrase`
- `cleanInput`
- `fingerprint`
- `extractSkills`
- `validateConditions`
- `classify`
- `eligibleRoles`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| normalizedText | 11 | `export function normalizedText(text: string)` |
| normalizeTitle | 19 | `export function normalizeTitle(title: string)` |
| phrase | 41 | `export function phrase(text: string, term: string)` |
| phraseNormalized | 47 | `function phraseNormalized(hay: string, needle: string)` |
| cleanInput | 59 | `export function cleanInput(input: ClassificationInput): ClassificationInput` |
| fingerprint | 65 | `export function fingerprint(input: ClassificationInput)` |
| contextMatches | 70 | `function contextMatches(text: string, context: unknown)` |
| extractSkills | 78 | `export function extractSkills( input: ClassificationInput, config: IntelligenceConfig, ): SkillEvidence[]` |
| validateConditions | 188 | `export function validateConditions( raw: unknown, depth = 0, ): asserts raw is Condition` |
| condition | 238 | `function condition( c: Condition, input: ClassificationInput, title: string, skills: SkillEvidence[], availableSkills: Set&lt;string>, ): boolean` |
| classify | 274 | `export function classify( raw: ClassificationInput, config: IntelligenceConfig, ): ClassificationResult` |
| eligibleRoles | 507 | `export function eligibleRoles( config: IntelligenceConfig, preferences: string[], )` |
| active | 512 | `role: IntelligenceRow` |

## Direct dependencies

- `node:crypto`
- [server/normalization/description.ts](../../server/normalization/description.ts)
- [src/shared/intelligence.ts](../../src/shared/intelligence.ts)

## Importing modules

- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [server/intelligence/matching.ts](../../server/intelligence/matching.ts)
- [server/intelligence/merge.ts](../../server/intelligence/merge.ts)
- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)
- [server/intelligence/seed-db.ts](../../server/intelligence/seed-db.ts)
- [server/intelligence/service.ts](../../server/intelligence/service.ts)
- [server/jobs/admission.ts](../../server/jobs/admission.ts)

## Literal SQL and API references





## Validation and errors

`validateConditions`, `eligibleRoles`

Error identifiers: See delegated service/error types; no literal codes discovered.
