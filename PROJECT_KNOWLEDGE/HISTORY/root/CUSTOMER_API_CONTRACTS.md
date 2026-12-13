# Historical document: CUSTOMER_API_CONTRACTS.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](CUSTOMER_API_CONTRACTS.md.original.txt).

---

# Customer & Admin Discovery API Contracts — Step 14

## 1. Public Discovery Endpoints (`server/customer/public-service.ts`)
Read-only (`GET` only; `405 Method Not Allowed` otherwise), rate-limited (`180 req/min` per IP via `directapply_auth."rateLimit"` returning `429 + Retry-After: 60`), enforcing strict `CUSTOMER_ELIGIBLE_SQL` and allowlisted `CustomerJobCardItem` DTOs.

- **`GET /api/jobs`**: Full search, filtering, sorting, and keyset cursor pagination.
  - Query params: `q`, `role`, `category`, `country`, `region`, `city`, `workplace`, `employment`, `seniority`, `company`, `discovered` (`24h|3d|7d|14d|30d|any`), `salary_min`, `salary_currency`, `salary_period`, `sort` (`relevance|discovered|published|company|salary_desc|salary_asc`), `limit` (`1..50`), `cursor`.
  - Response (`CustomerFeedResponse`): `{ items: CustomerJobCardItem[], total, limit, next_cursor, has_more, sort, filters_applied }`.
- **`GET /api/jobs/recent`**: Eligible jobs ordered strictly by `discovered_at DESC, id DESC`.
- **`GET /api/jobs/suggestions?q=...`**: Up to `10` dynamic suggestions (`type: role | alias | company | location`, `value`, `label`, `meta`, `job_count`, `filter_key`). Cached `10s`, invalidated on `/api/admin/*` writes.
- **`GET /api/jobs/filters`**: Dynamic PostgreSQL facet options and live eligible job counts (`total_eligible_jobs`, `roles`, `categories`, `countries`, `cities`, `workplaces`, `employments`, `seniorities`, `companies`, `salary_currencies`, `salary_periods`). Cached `10s`, invalidated on `/api/admin/*` writes.

## 2. Authenticated Customer Recommendation Endpoint (`server/customer/service.ts`)
Requires verified customer session (`401` if unauthenticated). Sends `Cache-Control: private, no-store`.

- **`GET /api/customer/jobs/recommended?limit=20&cursor=...`**:
  - Response (`CustomerRecommendationsResponse`): `{ mode: "personalized" | "general", exact_matches: CustomerJobCardItem[], broader_matches: CustomerJobCardItem[], recent_fallback: CustomerJobCardItem[], total_exact, limit, next_cursor, has_more, applied_actions, weights_version }`.
  - Each recommended card includes deterministic `match_reasons: string[]` and `match_score: number`.
- **`PUT /api/customer/preferences`** & **`POST /api/customer/onboarding/complete`**: Persist updated customer preferences under RLS and log `preference_updated` analytics cleanly.

## 3. Admin Matching Configuration Endpoints (`server/intelligence/service.ts`)
Requires authenticated administrator session (`401`/`403` otherwise) and transactional `actor_id` verification.

- **`GET /api/admin/intelligence/matching`**: Reads singleton `public.customer_matching_settings` (`{ version, weights, updated_at, updated_by }`).
- **`PATCH /api/admin/intelligence/matching`**: Validates optimistic `expected_version` (`409` on conflict) and numeric bounds on weights/factors, atomically updates `customer_matching_settings`, and invalidates discovery cache.
