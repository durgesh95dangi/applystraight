# Historical document: JOB_SEARCH_ARCHITECTURE.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](JOB_SEARCH_ARCHITECTURE.md.original.txt).

---

# Job Search Architecture — Step 14

## 1. Design Goals & Infrastructure Boundaries
- **100% PostgreSQL & Rule-Based:** Zero external AI/LLM APIs, vector databases, Elasticsearch clusters, or Redis caches. All keyword matching, faceted counts, typeahead suggestions, cursor pagination, and personalized recommendations execute directly inside PostgreSQL (`server/customer/search.ts`, `server/customer/matching.ts`) behind Cloudflare Worker routing (`server/auth.ts`).
- **Admin-Driven Dynamic Data:** Every role, alias, relationship, category, company, country, city, workplace, employment, seniority, salary option, and matching weight is queried directly from PostgreSQL (`job_roles`, `role_aliases`, `role_relationships`, `job_categories`, `companies`, `job_effective_values`, `job_effective_locations`, `job_salary_ranges`, `customer_matching_settings`). Zero job counts or lists are hardcoded.
- **No Fabricated Inventory:** Draft, hidden, closed, duplicate-suppressed, invalid-URL, or blocking-issue jobs are never auto-published or exposed. Empty databases honestly display empty states.

## 2. Centralized Customer Job Eligibility (`CUSTOMER_ELIGIBLE_SQL`)
Defined in `server/customer/eligibility.ts` and enforced identically across public search, recent discovery feeds, suggestions, facet counts, and personalized recommendations:
1. `j.is_customer_eligible = true` (`source_status = 'active'`, `visibility_status = 'published'`, `effective_publication_valid = true`, `not duplicate_suppressed`, `not admin_blocked`).
2. `c.status = 'active'` (active company record).
3. `e.data->>'apply_url' ~ '^https?://[^[:space:]]+$'` (safe official HTTP/HTTPS employer destination, matched cleanly via partial index `effective_apply_valid_idx`).
4. `NOT EXISTS` any open `blocking` issue in `public.job_review_issues` (`severity = 'blocking' AND status = 'open'`).

All effective values (`title_normalized`, `normalized_role_id`, `job_category_id`, `workplace_type`, `employment_type`, `seniority_level`, `remote_eligibility`, `remote_eligible_countries`, `remote_eligible_regions`, `locations`, `salary_ranges`, `departments_normalized`, `description_text`, `apply_url`) resolve **admin-approved overrides and normalized fields** cleanly via `public.job_effective_values`. Internal admin fields (`admin_notes`, `raw_payload`, `overrides`, `sync_error`, `extraction_errors`, `publication_errors`) are never projected.

## 3. Two-Stage PostgreSQL Execution & Cache Strategy
- **Two-Stage ID Slicing (`search.ts`, `matching.ts`):** Filter & sort predicates first narrow down matching `job_id` rows using scalar/partial/GIN indexes (`sliced` / `picked` CTEs), and extract TOAST JSONB columns (`locations`, `departments_normalized`, `salary_ranges`, `description_excerpt`) only for the final `<= 21`–`51` page rows (or `<= 800` pre-scored recommendation candidates).
- **Pre-Resolved Taxonomy & Company Sets (`search.ts`):** Active role/alias/category and company text matches are resolved first against small lookup tables (`job_roles`, `role_aliases`, `job_categories`, `companies`) so the main 100k+ `jobs` scan runs index-friendly predicates without correlated alias joins inside `WHERE`.
- **Single-Pass Facets (`GROUPING SETS`):** `getPublicFilterFacets` computes total eligible counts alongside category, role, workplace, employment, seniority, and company breakdowns in a single `GROUP BY GROUPING SETS (...)` query over `effective_attrs_apply_valid_idx`.
- **Public-Only Short TTL Cache (`server/customer/cache.ts`):** `10s` in-memory Worker cache stores only non-personalized aggregate facets (`facets`, `total_eligible_jobs`) and typeahead suggestions (`suggestions:*`). Personalized recommendations (`/api/customer/jobs/recommended`) are never shared-cached (`Cache-Control: private, no-store`), and **all mutating `/api/admin/*` requests** immediately call `invalidatePublicDiscoveryCache()` so published, hidden, overridden, or closed jobs reflect without stale counts.
