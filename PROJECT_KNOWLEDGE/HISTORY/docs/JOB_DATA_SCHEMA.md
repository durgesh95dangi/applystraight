# Historical document: docs/JOB_DATA_SCHEMA.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](JOB_DATA_SCHEMA.md.original.txt).

---

# Unified normalized job contract

Step 7 introduced configuration and temporary normalization. Step 8 adds explicit permanent ingestion using this same contract; see [permanent fields and timestamp policy](../root/JOB_DATA_SCHEMA.md) and [database relationships](../root/DATABASE_SCHEMA.md). Ordinary extraction/normalization remains temporary until Import Jobs or Import Normalized Jobs is selected. The TypeScript source of truth is `src/shared/normalization.ts`; the provider-independent engine is `server/normalization/engine.ts`.

## Input boundary

`NormalizationInput` accepts the shared extracted fields used by Greenhouse, and optional explicit job-specific location arrays, team values and structured salary ranges for future adapters. The engine never reads provider-specific keys from `raw_source_data`. Generic, explicitly named job metadata can supply employment type, team, seniority, workplace and salary evidence. Company headquarters and company-wide office catalogs are never substituted for job location.

The input is not mutated. Original title, location, department/team values, employment and salary text remain separate from normalized business fields. Original provider payload and metadata remain private on internal normalized records. Missing information stays null, an empty collection, or a documented `unknown` enum.

## Source identity and classification

| Field                                                          | Type / meaning                                                                                                                                                                          |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `company_id`, `board_id`, `source_provider`, `external_job_id` | Nullable strings; all must be present for current production validation. Playground deliberately omits them.                                                                            |
| `source_internal_job_id`, `requisition_id`                     | Optional original source identifiers, never generated from unrelated fields.                                                                                                            |
| `title_original`, `title_normalized`                           | Original title versus Unicode/entity/whitespace/alias normalization; meaningful qualifiers and numerical levels preserved.                                                              |
| `normalized_role`, `normalized_role_id`                        | Specific role label and stable taxonomy ID, or null when no reliable match.                                                                                                             |
| `role_family`                                                  | Configurable family label from the matched role.                                                                                                                                        |
| `job_category`, `job_category_id`                              | Matched category label/stable ID; `Unclassified` / `unclassified` fallback.                                                                                                             |
| `seniority_level`                                              | `internship`, `entry`, `junior`, `mid`, `senior`, `lead`, `staff`, `principal`, `manager`, `director`, `executive`, `unknown`. No implicit mid-level or numerical-level interpretation. |

## Departments, teams and geography

`departments_original`, `departments_normalized`, `teams_original`, `teams_normalized` are arrays. Department aliases do not become a job role. A role rule may require supporting department evidence, but must still match the title.

`location_raw` remains the source text. `locations` contains up to 30 distinct normalized location objects from explicit job fields and semicolon-separated locations. Commas are not treated as independent locations. Explicit job-associated office location strings are supported; office names alone are not assumed to be cities.

Each location contains:

- `original_location`: the original location entry.
- `city`, `state_or_region`, `country`, `country_code`: resolved values or null. Country codes use alpha-2 codes from the local country dictionary; the package's user-assigned XK extension is excluded.
- `location_type`: `city`, `country`, `region`, `remote`, `unknown`.
- `normalization_status`: `normalized` or `needs_review`.

Unknown cities, contradictory country context and ambiguous bare places such as London, Springfield, Paris, Portland or Cambridge remain unresolved. A curated full alias such as `San Francisco, CA` resolves the state abbreviation using the full job location rather than incorrectly treating CA as Canada. Equivalent normalized locations are removed from the output list without creating separate jobs; original input values remain preserved privately. A 30-entry cap adds a review warning.

`workplace_type` is `remote`, `hybrid`, `onsite` or `unknown`. Evidence order is structured workplace, explicit job metadata, explicit title/location indicators, then narrow unambiguous description statements. Conflicting or negative evidence yields unknown with a warning. A city never implies onsite; experience with remote teams never implies remote work.

`remote_eligibility` is independent: `worldwide`, `country_restricted`, `region_restricted`, `location_restricted` or `unknown`. `remote_eligible_countries` and `remote_eligible_regions` preserve explicit restrictions. Plain Remote remains geographically unknown; no visa or sponsorship inference is made. Unsupported natural-language restrictions remain in the original description and require review rather than speculative parsing.

## Employment, description and compensation

| Field                                                          | Meaning                                                                                                                                             |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `employment_type_original`                                     | Original explicit employment text, including recognized job metadata when supplied.                                                                 |
| `employment_type`                                              | `full_time`, `part_time`, `contract`, `temporary`, `internship`, `apprenticeship`, `freelance`, `volunteer`, `unknown`.                             |
| `working_hours_type`                                           | `full_time`, `part_time` or `unknown`. Permanent does not imply full time.                                                                          |
| `contract_type`                                                | `permanent`, `fixed_term`, `independent` or `unknown`. Full-time fixed-term preserves both dimensions.                                              |
| `description_html_sanitized`                                   | Server-parsed allowlisted HTML preserving headings, paragraphs, lists and safe tables/links. Original HTML is never exposed.                        |
| `description_text`                                             | Readable plain text from sanitized HTML, for future indexing. No AI rewriting or summarization.                                                     |
| `salary_original`                                              | Explicit original salary text, or null.                                                                                                             |
| `salary_min`, `salary_max`, `salary_currency`, `salary_period` | Single reliable range only. Currency is never inferred from an ambiguous symbol.                                                                    |
| `salary_ranges`                                                | Explicit independent ranges with min/max, currency, period and optional location. Multiple ranges are not collapsed into a misleading scalar range. |

Salary periods: `hourly`, `daily`, `weekly`, `monthly`, `annual`, `unknown`. Accepted textual examples include `USD 100,000–130,000 per year`, `GBP 50,000 annually` and `INR 15–20 LPA`. The first version supports explicit ISO currency codes in the documented parser allowlist; unrecognized formats/currencies remain null with original values preserved. No salary estimation, exchange-rate conversion, bonus/equity conflation or broad description mining occurs.

## URLs and timestamps

`source_job_url` and `apply_url` accept only valid absolute HTTP(S) URLs without credentials, control characters or whitespace. Meaningful query parameters are preserved. Missing application URLs are not guessed; publication suitability is flagged. URL validation performs no network request.

- `source_published_at`: original publication date only when supplied and valid.
- `source_updated_at`: source modification date, kept separate from publication.
- `extracted_at`: source retrieval time.
- `normalized_at`: normalization clock time.

All valid timestamps are returned in UTC ISO format. Invalid dates become null and appear in `invalid_fields`/warnings. Neither update nor extraction time substitutes for publication. `first_seen_at` and `last_seen_at` are assigned by Step 8 permanent storage, separately from normalized source timestamps.

## Quality, provenance and determinism

`normalization_version` is `engineVersion:configurationVersion`, for example `1.0.0:1`. A batch loads exactly one immutable snapshot and compiles/indexes rules once. A historical snapshot with another engine version is rejected rather than silently replayed under incompatible semantics.

The same input and version produce the same normalized business fields. Processing duration and the normalization clock naturally vary; tests can inject a fixed clock. No network, AI, database query per job or nondeterministic classification is used.

`matched_rule_ids` lists applied stable rules. `field_provenance` records the source/evidence and matching rule IDs for each normalized module. `normalization_warnings`, `missing_fields`, `invalid_fields` and `quality_checks` explain each outcome. `data_quality_score` is completeness/validation, not statistical confidence.

| Quality component              |  Points |
| ------------------------------ | ------: |
| Complete source identity       |      20 |
| Usable normalized title        |      15 |
| Valid application URL          |      15 |
| Description available          |      10 |
| At least one resolved location |      10 |
| Reliable role classification   |      10 |
| Known employment type          |       5 |
| Known workplace type           |       5 |
| Valid publication date         |       5 |
| Valid source update date       |       5 |
| **Total**                      | **100** |

`normalization_status` is:

- `invalid`: missing production source identity or unusable title.
- `needs_review`: unknown role, missing valid application URL, warnings/conflicts, or playground mode.
- `normalized`: valid required identity/title/application URL, reliable role and no review warnings. Missing optional salary, seniority or employment information does not automatically invalidate a job.

Playground outputs explicitly set `validation_mode: playground`, remain needs_review and do not certify sample identity for production. Production extraction outputs use `validation_mode: production`.

## Private/public boundary and temporary retention

Internal `NormalizedJob` includes `raw_source_data` and `source_metadata`. `NormalizedPreviewJob` omits both. The API returns at most 100 rows sharing a 768 KiB serialized-row budget, plus summary. Long titles/descriptions are visibly abbreviated with `preview_abbreviated`; clipped HTML is sanitized again. Preview search and filters operate on displayed rows, not an entire permanently stored corpus.

Step 7 extends Step 6 retention: original extracted rows use an actor- and application-scoped memory cache with five-minute access expiry. Physical expired-entry removal occurs on the next cache operation or isolate disposal. Each entry is bounded to 100 rows / 1 MiB serialized source data; each isolate holds at most eight entries / 8 MiB serialized source data. The cache is not PostgreSQL, disk, local storage or a shared service. New normalization uses those original rows without another ATS request. Server-side processing retains full originals within this bounded sample before response projection.

Extraction status/completeness and full extracted counts remain separate from sampled normalization. Successful normalization never converts a partial source snapshot into complete. Cache misses, eviction, another serverless instance, expired data or restarted processes return 410 and require a new extraction. There is no implicit provider refetch. Authorization and board/company eligibility are rechecked on normalization. The browser keeps only the latest safe review projection in memory; it clears on expiry/full page exit. SPA navigation can retain it for temporary review.

Pure engine batches support at most 10,000 jobs for offline/future services. HTTP extraction normalization is restricted to the cached sample of at most 100. The 10,000-job benchmark is not a claim that this size fits a Cloudflare Free isolate or CPU budget.
