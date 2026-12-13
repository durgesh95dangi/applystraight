# Historical document: JOB_DATA_SCHEMA.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](JOB_DATA_SCHEMA.md.original.txt).

---

# Permanent job data contract

Step 10 extends the shared input with optional `structured_locations` (original label, city, state/region and country), alongside existing multiple-location/team/salary inputs. Explicit recognized addresses feed the existing location relationships; no provider-specific jobs schema is added. Lever and Ashby preserve complete original postings privately while mapping safe complete descriptions and independent base salary ranges. Lever source dates stay unknown; Ashby publication means last published. See [provider mapping](ATS_PROVIDER_MAPPING.md).

Ingestion history adds `excluded_records` through `ats_provider_extraction_v1`. Eligible source count is received minus excluded, or unknown when received is unknown. Explicit unlisted Ashby rows are excluded separately from invalid/skipped/failed jobs. Full raw payloads and administrative information remain outside listing/preview DTOs.

Step 7's provider-independent normalization contract remains documented in [docs/JOB_DATA_SCHEMA.md](../docs/JOB_DATA_SCHEMA.md). Step 8 maps those fields into the relational schema in [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md), rather than storing the normalized document solely as JSON.

Identity: UUID `id`, company, optional board, provider, external posting string, optional internal/requisition strings. Classification: original/normalized title, role/category IDs, family and seniority. Information: sanitized HTML/plain description, original location, workplace, remote eligibility/countries/regions, original/normalized employment, contract and hours. Related tables retain multiple locations, department/team names and salary ranges. Scalar salary fields are summaries; `NUMERIC(20,4)` ranges remain independent by location/currency/period without conversion or estimation. Original source values remain private and available for re-normalization.

Quality retains normalization status, warnings, matched rules, field provenance, missing/invalid fields, score and engine:rule version. A `needs_review` job may be stored as a draft; structurally invalid identity/title/relationships/observation or invalid amounts are skipped. HTML passes the existing normalization sanitizer. Stored listing DTOs expose explicit safe columns and geography, never raw source/accepted input or lease tokens.

| Timestamp                    | Meaning / update policy                                                                                                                                                 |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `source_published_at`        | Provider publication time, nullable; never replaced with import time. A later missing/invalid value preserves a known publication date.                                 |
| `source_updated_at`          | Provider update time, nullable; older reported updates are rejected. A clock-only change does not imply business content changed.                                       |
| `first_seen_at`              | Database discovery time on first insertion, immutable on every reimport.                                                                                                |
| `last_seen_at`               | Latest accepted observation, monotonic. Initial insertion uses database statement time; later imports use validated extraction time clamped above existing observation. |
| `last_source_observed_at`    | Extraction observation used to reject older cached/live observations independently of initial discovery time.                                                           |
| `last_content_change_at`     | Changes only when source business content hash changes. Rule/version-only updates preserve it.                                                                          |
| `published_at` / `hidden_at` | Step 9 platform publication/hiding actions; ingestion preserves them.                                                                                                   |
| `created_at` / `updated_at`  | Internal database creation/write clocks. `updated_at` can change on an unchanged observation.                                                                           |

All timestamps are `TIMESTAMPTZ`; JSON emits ISO UTC. Dashboard “Newly Discovered Jobs Today” uses `first_seen_at` and the explicit Asia/Kolkata calendar boundary.

Source status (`active`, `closed`, `unknown`) and visibility (`draft`, `published`, `hidden`) are separate. Imports start as `active` + `draft`, never auto-publish. No absence-based closing, deletion or visibility control exists. The generated future customer eligibility flag requires active source + published visibility + valid application URL + normalized status. It does not enable a public API.

Original generic fields carry presence markers: `present`, `removed`, `unavailable`, `invalid`. Missing/invalid optional values retain reliable accepted data. Explicit null/empty removals replace source-managed data atomically; source timestamps preserve known values. Exact behavior and limitations are in [JOB_INGESTION.md](JOB_INGESTION.md).
