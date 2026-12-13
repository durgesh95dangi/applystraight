# Historical document: SEARCH_RANKING_RULES.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](SEARCH_RANKING_RULES.md.original.txt).

---

# Search & Ranking Rules — Step 14

## 1. Keyword Normalization & Query Expansion (`prepareSearchQuery`)
1. Collapses whitespace and NFKC-normalizes input (`max 120 chars`, rejects NUL bytes).
2. Expands standard job-title abbreviations cleanly (`sr -> senior`, `jr -> junior`, `mgr -> manager`, `eng -> engineer`, `dev -> developer`, `pm -> product manager`, `pmm -> product marketing manager`, `ux -> user experience`, `ui -> user interface`, `swe -> software engineer`, `qa -> quality assurance`, `ml -> machine learning`, `fe -> frontend`, `be -> backend`).
3. Generates singular/plural word variants for multi-token matching and safe `tsquery` conjunctions `(sr | senior) & product & designer`.

## 2. Deterministic Relevance Tiers (`sort=relevance`)
1. **`1000`:** Exact normalized or original job title phrase match (prevents e.g. `"Product Marketing Manager"` from conflating with `"Product Manager"`).
2. **`850`:** Exact normalized role match (`e.normalized_role_id` or primary `job_role_mappings`).
3. **`740`:** Exact enabled `role_aliases.normalized_title` match (e.g., `"UI/UX Designer"`, `"React Developer"`).
4. **`650`:** Substring phrase match inside normalized/original title.
5. **`580`:** Substring phrase match against pre-resolved `role_aliases`.
6. **`460`:** All expanded query tokens match across normalized title and role names.
7. **`430` / `400`:** Exact / partial active company match (`c.name`).
8. **`320`:** Category (`cat.name`) or department (`job_departments.normalized_name`) match.
9. **`220 + 40 * similarity`:** Length-bounded `pg_trgm` trigram similarity (`abs(len(title) - len(query)) <= max(4, floor(len(query) * 0.25))`) catching genuine typos like `"Prodcut Desiger"` without matching missing qualifier words (`"Product Marketing Manager"` vs `"Product Manager"`).
10. **`120 + 40 * ts_rank`:** Full-text `e.search_document` match (`effective_search_doc_idx`).
11. **`+8` tie-breaker:** Recently discovered within 7 days (`first_seen_at >= now() - interval '7 days'`), followed by `discovered_at DESC, j.id DESC`.

## 3. Filters, Salary Isolation & Keyset Pagination
- **Combination Semantics:** `OR` within any single filter group (`country=US,GB`), `AND` across separate filter dimensions (`category` AND `workplace` AND `country` AND `discovered`). Multi-location/multi-department filters use `EXISTS` predicates so listings with multiple locations never duplicate.
- **Country Search + Remote:** Country filters match physical `job_effective_locations.country_code`, `country_restricted` remote roles explicitly listing that country (`e.data->'remote_eligible_countries'`), or confirmed `worldwide` remote roles — excluding US-only remote listings when filtering for `IN`.
- **Single-Currency Salary Isolation:** `salary_min` requires matching explicit `salary_currency` and `salary_period` on `public.job_salary_ranges`, preventing invalid cross-currency (`USD` vs `EUR`/`INR`) or hourly-vs-annual comparisons.
- **Sorts & Keyset Cursors:** Supports `relevance`, `discovered`, `published`, `company`, `salary_desc`, `salary_asc` using validated base64url keyset tuples (`v=1`) with deterministic `id DESC` tie-breakers (no duplicate or skipped rows across pages).
