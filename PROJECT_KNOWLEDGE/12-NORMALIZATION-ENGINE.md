# Universal normalization and job intelligence

[server/normalization/engine.ts](../server/normalization/engine.ts) Normalizer consumes a versioned RuleSnapshot and NormalizationInput, producing NormalizedJob with original values, interpreted fields, warnings, invalid fields and provenance. The engine is deterministic and shared by preview, ingestion, re-normalization and workers.

## Transformation pipeline

- Title/role/category/seniority use configured taxonomy and prioritized rule matches. Do not classify Product Marketing Manager as Product Manager merely because words overlap.
- Departments/teams retain structured source evidence and configured aliases.
- Location normalization handles multiple source locations and country/region aliases, preserving unresolved city/state data as warnings instead of inventing geography.
- Workplace is distinct from remote eligibility. Remote restrictions require explicit evidence; unknown remains unknown.
- Employment, contract and hours use field-specific mappings.
- Description HTML is sanitized with the owned allowed-content policy; text derives from sanitized content.
- Date parsing distinguishes source publication/update and extraction/discovery. Missing publication dates stay null.
- Salary parsing accepts validated structured ranges or conservative complete currency/range/period strings. Ambiguous text is preserved with a warning; bonus/equity is not silently reported as base salary.
- Quality classifies valid/needs_review/invalid with blocking issues. Unknown optional fields are not a reason to fabricate a value.

Actual transformations are distributed across normalization/classification.ts, locations.ts, employment.ts, values.ts, description.ts and quality.ts. Their exact signatures and callers are in [the module reference](04-CODEBASE-MAP.md).

## Representative controlled inputs

| Input | Interpretation | Qualification |
| --- | --- | --- |
| USD 150,000 - 190,000 per year | USD minimum/maximum, annual period | Complete accepted salary syntax in values.ts |
| Ambiguous compensation without currency/period | No fabricated numeric salary | Original preserved; warning/review |
| Remote without geography | Remote workplace, unknown eligibility | Not automatically worldwide |
| Product Designer with Figma/prototyping | Digital design evidence | Classification configuration decides scores |
| Product Designer with CAD/SolidWorks/manufacturing | Industrial evidence and exclusions | Disambiguation uses title/context/skills, not bare title overlap |

Examples describe executable contracts and controlled test coverage, not new live vacancy observations.

## Administration and reprocessing

Use /admin/normalization for versioned categories/roles/rules, test a rule in the playground, inspect warnings, then re-normalize deliberately. APIs validate optimistic versions and save rule-version history. Updating a rule does not imply every old job instantly changes; explicit re-normalization/backfill applies later. Active typed job overrides remain independent.

Job Intelligence is a related additional subsystem: role families, directional related roles, aliases, skills, classification rules and deterministic classification evidence. [server/intelligence/engine.ts](../server/intelligence/engine.ts) classify/extractSkills and the classification worker use the same configuration. Protected corrections, backfill impact preview, retry tasks and CSV are managed inside /admin/intelligence. Classification confidence/coverage is not independently measured production accuracy.


```mermaid
flowchart TB
 input["NormalizationInput"]:::service --> snapshot["Versioned taxonomy and rules"]:::db
 snapshot --> title["Title - role - seniority - departments"]:::service
 title --> location["Locations - workplace - explicit remote geography"]:::service
 location --> salary["Conservative salary and timestamp normalization"]:::service
 salary --> sanitize["Description HTML sanitizer"]:::service
 sanitize --> quality{Quality and required fields}:::service
 quality --> valid["NormalizedJob with provenance"]:::service
 quality --> review["Warnings or needs_review"]:::error
 quality --> invalid["Invalid record stays unpublishable"]:::error
 classDef ui fill:#e7f0ff,stroke:#4d7ec4,color:#111;
 classDef service fill:#f0e8fc,stroke:#8d72ab,color:#111;
 classDef external fill:#fff0e1,stroke:#bc8650,color:#111;
 classDef db fill:#e4f3e8,stroke:#62a47c,color:#111;
 classDef worker fill:#fff4d5,stroke:#c2a45b,color:#111;
 classDef error fill:#fbe7e7,stroke:#bd6b6b,color:#111;
 classDef infra fill:#eceff2,stroke:#87929d,color:#111;
```
