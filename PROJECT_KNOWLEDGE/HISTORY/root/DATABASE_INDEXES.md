# Historical document: DATABASE_INDEXES.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](DATABASE_INDEXES.md.original.txt).

---

# Database Indexes — Step 14 Customer Discovery & Performance

## 1. Customer Search Migration (`20261205030000_customer_search.sql`)
- `jobs_customer_discovered_idx` (`public.jobs (first_seen_at desc, id desc) where is_customer_eligible`) — Accelerates `sort=discovered`, keyset pagination, and recent discovery feeds.
- `jobs_customer_published_idx` (`public.jobs (source_published_at desc nulls last, first_seen_at desc, id desc) where is_customer_eligible`) — Accelerates employer publication sorting (`sort=published`).
- `jobs_customer_company_idx` (`public.jobs (company_id, first_seen_at desc, id desc) where is_customer_eligible`) — Accelerates company filters and company directory counts.
- `jobs_orig_title_trgm_idx` (`public.jobs using gin (lower(title_original) gin_trgm_ops)`) — Accelerates original ATS title substring and trigram matching.
- `effective_title_trgm_idx` (`public.job_effective_values using gin (lower(title_normalized) gin_trgm_ops)`) — Accelerates override-resolved title search and typo similarity.
- `role_aliases_trgm_idx` (`public.role_aliases using gin (normalized_title gin_trgm_ops) where is_enabled`) — Accelerates live typeahead suggestions and synonym resolution.
- `effective_cat_role_attrs_idx` (`public.job_effective_values (job_category_id, normalized_role_id, workplace_type, employment_type, seniority_level)`) — Supports structured attribute filters.
- `effective_loc_country_city_idx` (`public.job_effective_locations (country_code, lower(city), lower(state_or_region), job_id)`) — Accelerates country/city/region lookups without row duplication.
- `job_dept_norm_idx` (`public.job_departments (job_id, kind, lower(normalized_name))`) — Accelerates department keyword matches.
- `job_salary_comp_idx` (`public.job_salary_ranges (job_id, currency, period, minimum_amount, maximum_amount)`) — Supports single-currency salary range filtering and salary sorts.
- `job_review_blocking_open_idx` (`public.job_review_issues (job_id) where severity = 'blocking' and status = 'open'`) — Fast exclusion of jobs with open blocking validation issues.
- `customer_search_events_recent_idx` (`public.customer_search_events (created_at desc, event_type)`) — Supports recent discovery/preference analytics queries.

## 2. Step 14 Performance Index Refinement (`20261205040000_customer_search_perf.sql`)
Added after 100,000-row benchmark profiling eliminated TOAST JSONB decompression and enabled full Index-Only / Bitmap Index plans:
- `effective_apply_valid_idx` (`public.job_effective_values (job_id) where (data->>'apply_url') ~ '^https?://[^[:space:]]+$'`) — Encodes the effective HTTP(S) `apply_url` eligibility predicate directly into a partial B-tree index.
- `effective_attrs_apply_valid_idx` (`public.job_effective_values (job_id, job_category_id, normalized_role_id, workplace_type, employment_type, seniority_level) where (data->>'apply_url') ~ '^https?://[^[:space:]]+$'`) — Covering partial index supporting single-pass `GROUPING SETS` facet aggregation and attribute filtering with zero heap TOAST reads.
- `effective_search_doc_idx` (`public.job_effective_values using gin (search_document)`) — GIN full-text index on effective searchable documents and abbreviation/synonym `tsquery` expansion.
- `companies_name_trgm_idx` (`public.companies using gin (lower(name) gin_trgm_ops) where status = 'active'`) — Active company prefix and trigram lookup index.
- `job_dept_trgm_idx` (`public.job_departments using gin (lower(normalized_name) gin_trgm_ops)`) — Department `ilike` trigram index ensuring `BitmapOr` plans stay index-backed.
