# Historical document: docs/NORMALIZATION_RULES.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](NORMALIZATION_RULES.md.original.txt).

---

# Universal normalization rules and administration

Final QA (3 December 2026): ambiguous two-part city/state suffixes such as Boston, MA do not establish a country. A curated alias or structured country must disambiguate; otherwise retain unknown/review. Known Bangalore, IN and explicit-country cases retain regression coverage. [Final reconciliation](../../QA-REPORTS/HISTORICAL/docs/SOURCE_TO_DATABASE_RECONCILIATION.md) records 40 real-job samples and 800 passing comparisons.

Step 10 provider integration retains this rule engine and immutable batch versions. Lever/Ashby native team, employment, workplace, multiple-location and base-salary fields feed existing normalization. Optional structured_locations supplies explicit city/region/country before ambiguous label parsing; original labels and uncertain values remain visible. isRemote never establishes worldwide eligibility. Lever publication/modification dates remain unknown; Ashby publishedAt is last publication. Full original descriptions/compensation remain private; safe assembled descriptions retain meaningful sections. [Provider mappings](../root/ATS_PROVIDER_MAPPING.md) and [Phase 10 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_10.md) document the verified extensions.

Step 7 runs on the existing Vite/React and Cloudflare Worker application. It does not introduce Next.js, background workers, permanent jobs or AI. See [job contract](JOB_DATA_SCHEMA.md), [implementation report](STEP_7_IMPLEMENTATION.md) and [project tracker](../root/TASKS.md).

## Initial configuration

Engine version: `1.0.0`. Initial configuration version: `1`. The idempotent seed contains **20 categories, 76 roles and 161 rules**. Configuration is extensible without schema changes. Categories and roles have stable IDs independent of editable labels; a role stores its category and family. A role alias is a normal role rule targeting the role ID.

Categories: Engineering and Technology; Design and Creative; Product and Project Management; Data and AI; Marketing and Growth; Sales and Customer Success; Business and Operations; Finance and Accounting; Human Resources; Healthcare; Legal; Education; Administration; Manufacturing; Logistics; Retail; Hospitality; Construction; Other; Unclassified.

Initial technology/design/business roles include all roles requested in the Step 7 brief. Additional representative roles cover nursing/medicine, legal, teaching, office administration, manufacturing, logistics, retail, hospitality and construction. Sales Engineer is an explicit sales role; Design Engineer remains unclassified until reliable rules are configured.

| Rule category        | Initial count | Output                                                                    |
| -------------------- | ------------: | ------------------------------------------------------------------------- |
| `role`               |            87 | `{ value: roleId }`, optional supporting `department`                     |
| `title_alias`        |             7 | `{ value: replacement }`                                                  |
| `seniority`          |            15 | Documented seniority enum                                                 |
| `department_alias`   |             5 | Canonical department label                                                |
| `employment`         |            11 | Employment enum                                                           |
| `contract`           |             4 | Contract enum                                                             |
| `workplace`          |             6 | Workplace enum                                                            |
| `remote_eligibility` |             2 | Eligibility enum, optional explicit `countries` / `regions`               |
| `city_alias`         |            13 | City, optional state/region, alpha-2 country code                         |
| `country_alias`      |             4 | Alpha-2 country code                                                      |
| `region_alias`       |             7 | Canonical region label                                                    |
| `team_alias`         |             0 | Supported configurable team aliases; no invented initial team assignments |

Unknown/missing values are preserved rather than forced into the nearest role. Product Marketing Manager, Engineering Manager and UI/UX Designer have specific mappings; a single ambiguous keyword such as manager, engineer, designer, product or sales cannot establish a role. Department evidence can support a title rule but never classify a job alone. Product Manager and Account Manager do not automatically imply people-management seniority.

## Matching and safety

Rules support `exact`, `phrase`, `word` and restricted `regex`. Literal matching uses Unicode NFKC, trimmed/collapsed whitespace and locale-stable lowercase. Phrase/word matches require Unicode letter/number boundaries and cannot match unrelated substrings. Exact lookups are indexed; other matchers are grouped by category and compiled once per batch.

Ordering: higher numeric priority, exact specificity, longer literal pattern, stable rule ID. Different outputs at an equally authoritative winning priority are treated as a conflict and left unknown/unclassified. Save validation rejects duplicate patterns and directly overlapping equal-priority rules with different outputs. Regex overlap cannot be fully predicted for every possible title, so runtime conflict detection remains authoritative and safe.

Regex uses the pure JavaScript [RE2JS engine](https://github.com/le0pard/re2js), never a native JavaScript RegExp built from administrator text. Patterns are limited to 200 characters; lookarounds, backreferences, nested repetitions and oversized repetition counts are rejected. RE2 matching is non-backtracking. There is no expression evaluation, script execution or user-defined function body. Text inputs are bounded, as are total rules and batch size. Regex title replacements use literal configured output, not executable or capture-substitution code.

Configuration limits: 2,000 rules; 1,000 categories or roles; names/output labels up to 160 characters; descriptions up to 2,000; output object up to 2 KiB; priorities 0–10,000. All input/output categories and enums are validated. Location country codes must exist in the local dictionary. Geographic restrictions require non-empty country/region lists; worldwide rules cannot simultaneously restrict geography.

## Database and versioning

Migration: `supabase/migrations/20261130020000_normalization.sql`, version `normalization_v1`. The existing ordered runner initializes seeds through `server/normalization/seed-db.ts` in the same migration transaction, then installs guarded write triggers. **Use `npm run db:migrate`; the seed bootstrap is part of that runner, not a standalone SQL-only deployment procedure.** Local `npm run dev` also uses the runner. Restart the dev process after code changes so new server routes and migrations load.

Tables:

- `public.job_categories`: stable text ID/slug, name, description, enabled state, creator and timestamps.
- `public.job_roles`: stable text ID/slug, category FK, family, name, description, enabled state, creator and timestamps.
- `public.normalization_rules`: stable ID, category, match type, pattern, structured output, priority, enabled state, description, creator and timestamps.
- `public.normalization_rule_versions`: integer version, complete configuration snapshot, creator and timestamp. Runtime cannot update/delete versions.

Runtime grants are backend-only with RLS; browser roles have no access. Guarded writes require a verified, currently authorized administrator in the transaction context. Identity/creation fields stay immutable. Configuration edits, immutable version creation and a private audit event commit atomically under a PostgreSQL advisory lock. Every write requires the current `expected_version`; stale writers receive 409. Failed/duplicate writes roll back without advancing the version. There are no destructive migrations.

Seeds initialize only when there is no version history and use conflict-safe inserts. Running the migration/seed procedure again leaves administrator-customized labels/rules intact. Seed creator is null (system initialization); later versions and changes have the authenticated actor. Audit events record change category and actor without raw rule bodies/job data. Immutable snapshots provide the exact configuration history.

A normalization batch reads one immutable snapshot. No database access occurs inside per-job modules. Historical replay requires the matching engine version. Configuration changes during a running batch affect the next batch only.

## Protected API

All endpoints use the current Better Auth admin guard; mutations require the canonical Origin. Private responses use no-store. There are no server actions in this runtime.

| Endpoint                                         | Operation                                                                                   |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| `GET /api/admin/normalization/configuration`     | Current snapshot, actual counts, latest 50 version metadata entries and dataset attribution |
| `GET /api/admin/normalization/versions/:version` | Immutable historical snapshot                                                               |
| `POST /api/admin/normalization/categories`       | Add category                                                                                |
| `PATCH /api/admin/normalization/categories/:id`  | Edit label/description/enabled state                                                        |
| `POST /api/admin/normalization/roles`            | Add role/family/category relationship                                                       |
| `PATCH /api/admin/normalization/roles/:id`       | Edit role/family/category/enabled state                                                     |
| `POST /api/admin/normalization/rules`            | Create validated mapping                                                                    |
| `PATCH /api/admin/normalization/rules/:id`       | Edit mapping, priority or enabled state                                                     |
| `POST /api/admin/normalization/rules/test`       | Test the actual restricted matcher without saving; requires current expected version        |
| `POST /api/admin/normalization/playground`       | Normalize bounded sample input using current or requested historical version                |
| `POST /api/admin/normalization/extractions/:id`  | Normalize private temporary source rows, rechecking current actor/company/board/version     |

Normalization mutations/testing are limited to 30 requests per administrator/minute in the existing PostgreSQL rate-limit table. Request bodies retain the shared 128 KiB ceiling. Playground title length is at most 400; description at most 60,000 characters; other scalar values at most 2,048. No private source object or fabricated production identity is accepted from playground callers. Extraction normalization accepts an empty object, not browser-supplied job records. Version/identity/extra-field errors are rejected with safe messages. No source/application URL is fetched by normalization.

## Administrator workflow

`/admin/normalization` replaces the placeholder with Overview, Job Categories and Roles, Location Rules, Employment and Workplace Rules, Rule Management, Normalization Playground and Unclassified Review. Overview counts come from the current snapshot; version history is actual persisted configuration history.

Use taxonomy forms to add/edit stable categories and roles, assign families/categories and enable/disable roles. Use rule sections to search/filter, edit mappings/priorities/status, test a sample before saving, and manage role aliases. A supporting department can narrow a role rule. Labels can change while stable IDs remain unchanged.

The playground runs the real server engine and shows original input, normalized values, quality checks, matched rules, warnings and provenance. It is explicitly sample mode and never writes jobs.

For actual Greenhouse data: open an active company and enabled, connected board; Fetch Jobs; then Normalize Jobs. The engine reuses the bounded original temporary source records, not the abbreviated text displayed by Step 6 and not a new provider request. View/filter normalized rows and inspect original versus normalized details and sanitized description. Use Review unclassified jobs to see unresolved titles. Open a matching-rule editor, save a rule, return and rerun normalization against the same temporary extraction with the new configuration version.

Unclassified Review retains the latest safe projection across application navigation in the same tab. A full document reload/page exit deliberately clears browser review state. An original preview may also be evicted or unavailable on another serverless instance. In those cases the API returns 410 and the interface asks for a new extraction. No shared cache/background infrastructure or permanent job-level override is introduced.

## Geographic and sanitization attribution

Country names, alpha-2/alpha-3 mappings and English aliases use local files from [i18n-iso-countries 7.14.0](https://github.com/michaelwittig/node-i18n-iso-countries), MIT. The source has 250 entries, including a user-assigned XK extension; this implementation excludes that extension from standardized resolution. See [third-party notices](THIRD_PARTY_NOTICES.md). Cities are a deliberately small, configurable DirectApply dictionary v1, dedicated under CC0. Its initial mappings cover Bengaluru/Bangalore, Mumbai/Bombay, Hyderabad, Pune, New York City/NYC, San Francisco/CA, London with country context, Berlin, Sydney and Toronto. Regions are explicit aliases; they are not fabricated country-membership lists.

Description parsing uses [sanitize-html](https://github.com/apostrophecms/apostrophe/tree/main/packages/sanitize-html) 2.18.2 with a strict tag/attribute/scheme allowlist and [entities](https://github.com/fb55/entities) for HTML entity decoding. Scripts, styles, SVG/math/embedded content, handlers, images and unsafe/relative link destinations are removed. Safe structural HTML and HTTP(S) links remain. Sanitized HTML is the only description HTML rendered; raw provider HTML remains private.

## Scope and release limits

The parser intentionally favors unresolved values over speculative inference. The city dictionary is not a worldwide geocoder; free-form salary/currency parsing and language-specific role/description coverage are limited and configurable. The score is transparent completeness, not a probability of accuracy.

The pure engine supports up to 10,000 jobs; interactive HTTP normalization is bounded to 100 cached source rows. Benchmarks are local Node measurements, not Cloudflare billed CPU/peak isolate memory. Large batches need a separately verified execution budget. Hosting/resource checks and the Windows-blocked local Worker runtime are recorded in the implementation report. Do not start Step 8 before the final decision and required runtime verification are resolved.
