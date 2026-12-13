# Historical document: docs/QA_REPORT_PHASE_14.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](QA_REPORT_PHASE_14.md.original.txt).

---

# QA Report — Phase 14 (Customer Job Discovery, Search, Filtering and Personalized Matching)

**Date:** 6 December 2026 (Asia/Kolkata)  
**Decision:** **GO** (local development & customer application verification complete; ready for Step 15 company directory & saved jobs workflows; hosted Cloudflare/Supabase deployment remains separate release work).

## 1. Executive Summary
Step 14 connects the DirectApply customer application (`/home`, `/explore`) to real normalized, published jobs stored in PostgreSQL using zero external AI/LLM APIs, vector databases, or paid search infrastructure. All filter counts, facets, roles, aliases, companies, locations, salary filters, and matching weights (`public.customer_matching_settings`) are dynamically driven by PostgreSQL and Admin taxonomy/rules. Zero jobs or counts are hardcoded, and unpublished drafts are never exposed or auto-published.

## 2. Verification Summary (Observed After Final Edits)

| Suite / Verification | Result | Notes & Scope |
| --- | --- | --- |
| `npm run lint` (`ui:check`, `eslint`, `check-design-tokens`, `tsc --noEmit`, `prettier`) | **PASS** (`0` violations) | 42 admin/shared UI components, 22 shadcn component families, strict unused checks, strict design-token & formatting verification |
| `npm run deploy:check` (`tsc -b && vite build && wrangler deploy --dry-run`) | **PASS** | `CustomerApp` bundle `103.99 kB` cleanly separated from `AdminApp` `265.33 kB`; Worker bundle `3386.12 KiB` (`gzip: 689.69 KiB`) |
| `npm run test:customer` (`scripts/verify-customer.mjs`) | **PASS (`7/7` checks)** | Step 13 migration idempotency, redirect/input validation, onboarding save/resume/complete, RLS isolation, public projection, taxonomy search, HTTP service endpoints |
| `npm run test:worker` (`scripts/test-worker.mjs`) | **PASS** | Emitted Cloudflare Worker runtime under Miniflare + EmbeddedPostgres: guest `/api/jobs*` discovery, `/api/jobs/filters`, `/api/jobs/recent`, `/api/jobs/suggestions`, `405` on POST, `401` on unauthenticated `/api/customer/jobs/recommended`, admin `/api/admin/intelligence/matching`, verified customer `/api/customer/jobs/recommended`, session revocation on role downgrade, and full admin extraction/ingestion checks |
| `node --experimental-strip-types scripts/verify-step14-search.mjs` | **PASS** | Idempotent `customer_search_v1` & `customer_search_perf_v1` migrations, `11` eligible vs `9` strictly ineligible job fixtures (`inactive` company, closed source, `draft`, `hidden`, invalid publication, invalid effective `apply_url`, open `blocking` issue, suppressed duplicate, admin-blocked), zero banned keys (`admin_notes`, etc.), `16` search queries (exact/alias/acronym/typo/company/PMM vs PM disambiguation), multi-location dedup, US-only remote excluded from IN, salary currency/period isolation, multi-page keyset cursor pagination, Personas A–D, instant preference-update reactivity, admin hide/restore lifecycle, SQLi/bad-param validation (`400`/`405`), and 1k–100k synthetic scale benchmarks |
| Customer & Discovery Playwright E2E (`tests/customer.spec.ts` + `tests/customer-discovery.spec.ts`) | **PASS (`12/12`)** | Desktop (`Desktop Chrome`) + Mobile (`Pixel 7`): Guest `/explore` & `/home`, cursor `Load more jobs`, live suggestions + Escape, responsive drawer + touch target height (`>= 44px` via `min-h-12`), responsive overflow sweep (`320px–1920px`), Persona A India + US-remote exclusion + `Broader & uncertain matches` separation + preference switch reactivity, and full Admin publish -> override -> hide -> restore -> republish -> close lifecycle + weights API |
| Core Auth, Security, Design System & Intelligence Playwright Regressions | **PASS (`53/53`, `1` skip)** | `tests/auth.spec.ts`, `auth-design.spec.ts` (1 intentional desktop-only skip on mobile), `qa-security.spec.ts`, `design-system.spec.ts`, `project.spec.ts`, `admin-foundation.spec.ts`, `intelligence.spec.ts` |
| Admin Core, Companies, ATS, Jobs & Completion Playwright Regressions | **PASS (`72/72`, `8` skips)** | `tests/desktop-admin.spec.ts` (8 intentional desktop-only skips on mobile), `companies.spec.ts`, `ats.spec.ts`, `job-management.spec.ts`, `admin-completion.spec.ts` |
| Combined Playwright E2E Observed | **137 passed, 9 skips, 0 failures** | Desktop Chrome + Pixel 7 mobile emulation against isolated Playwright `--test` instance |

## 3. PostgreSQL Scale Benchmark & `EXPLAIN ANALYZE` (`scripts/verify-step14-search.mjs`)
Measured against an isolated EmbeddedPostgres PostgreSQL instance populated synthetically from `1,000` -> `10,000` -> `50,000` -> `100,000` eligible jobs with `ANALYZE` at each checkpoint:

| Scale (Eligible Jobs) | Keyword Search (`q="Product Designer"`) | Filtered (`engineering + remote`) | Recent Unfiltered (`cold count`) | Personalized `For You` | Cold Facets (`GROUPING SETS`) | Suggestions (`q="Product"`) | `EXPLAIN ANALYZE` Top-20 Query Plan |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **1,000** | `36.10 ms` | `6.11 ms` | `7.80 ms` | `19.38 ms` | `38.45 ms` | `5.64 ms` | `1.19 ms` |
| **10,000** | `416.64 ms` | `51.35 ms` | `102.43 ms` | `82.97 ms` | `75.50 ms` | `48.01 ms` | `0.23 ms` |
| **50,000** | `1,254.55 ms` | `65.38 ms` | `292.41 ms` | `148.53 ms` | `328.13 ms` | `209.17 ms` | `0.16 ms` |
| **100,000** | `3,370.30 ms` | `646.75 ms` | `3,108.27 ms` | `764.49 ms` | `1,291.89 ms` | `1,117.93 ms` | `0.28 ms` |

*Notes:* At `100,000` freshly bulk-loaded jobs, the `"Product Designer"` benchmark matches `~16,667` rows across a synthetic 6-title distribution before `relevance` scoring, and cold exact `count(*)` executes over all un-vacuumed rows. Narrow filtered searches execute in `646.75 ms` and personalized matching executes in `764.49 ms` at `100,000` jobs (`19.38–148.53 ms` at `1k–50k` jobs), while warm 10s facet/total caching serves unfiltered discovery counts in milliseconds without sacrificing instant `/api/admin/*` cache invalidation.

## 4. Defects Identified & Fixed During Verification
1. **Effective Remote Eligibility Overrides Ignored by Customer Queries:** `server/jobs/effective.ts` stores admin selections and overrides on `job_effective_values` (`e.remote_eligibility`, `e.data->'remote_eligible_countries'`, `e.data->'remote_eligible_regions'`) rather than mutating source columns on `public.jobs`. Both `server/customer/matching.ts` and `server/customer/search.ts` were updated to resolve coalesced effective fields first (`coalesce(e.remote_eligibility, j.remote_eligibility)` and `jsonb` country/region arrays), fixing E2E US-only remote exclusion for India customers.
2. **Double-Typo Trigram Matching & `"Product Marketing Manager"` Disambiguation:** Bounded trigram fuzzy checks with `abs(char_length(e.title_normalized) - char_length(query)) <= max(4, floor(0.25 * len))` using GIN `%` index operators (`similarity >= 0.36` for >=10 chars), fixing typo recall (`"Prodcut Desiger"`) while strictly rejecting incomplete multi-word shorter titles (`"Product Manager"` vs `"Product Marketing Manager"`).
3. **TOAST JSONB Scan & Per-Row Correlated Subqueries at 100k Scale:** Added migration `20261205040000_customer_search_perf.sql` (`effective_apply_valid_idx`, `effective_attrs_apply_valid_idx`, `effective_search_doc_idx`, `companies_name_trgm_idx`, `job_dept_trgm_idx`), two-stage `sliced`/`picked` ID slicing before JSONB extraction, single-pass `GROUPING SETS` facets, pre-resolved taxonomy/company sets, and lazy `recent_fallback`, reducing `100k` `personalized_ms` from `9.36 s` to `0.39–0.76 s` and `facets_cold_ms` from `6.40 s` to `1.18–1.29 s`.
4. **Mobile Touch Target Height Under 15px Root Font Scale:** Upgraded primary mobile trigger/pagination/drawer buttons (`Filters`, `Search`, `Load more jobs`, drawer `Apply filters` & `Reset`) in `src/customer/ExplorePage.tsx` from `min-h-11` (`41.25px` on 15px scale) to `h-12 min-h-12` (`>= 45px`, passing `>= 44px` accessibility bounds cleanly).

## 5. Remaining Scope & Non-Goals Check
- **Intentionally Deferred to Step 15:** Full company directory browsing (`/companies`), full job detail pages, persistent saved-job bookmarking (`/saved`), and saved-search management.
- **Confirmed Absent (Scope Boundaries):** No AI/LLM calls, vector embeddings, Redis, Elasticsearch, paid analytics, resume upload/parsing, auto-apply bots, MFA/2FA, or hardcoded job fixtures.
