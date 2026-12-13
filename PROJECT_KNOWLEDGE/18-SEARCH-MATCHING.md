# PostgreSQL search and deterministic matching

Explore parses URL state with src/shared/jobs-discovery.ts parseCustomerSearchParams. server/customer/search.ts searchPublicJobs builds bounded parameterized PostgreSQL queries over the public eligibility projection. Search uses the implemented full-text/trigram/alias strategy and effective fields; no vector database, external search cluster or AI ranker is required.

Administrator role aliases and classification rules assign stable role IDs to jobs through `job_role_mappings`. Customer onboarding stores those same standardized role IDs; personalized recommendations evaluate both the effective primary role and mapped roles. When classification configuration changes, the worker automatically sweeps stale active jobs, so existing jobs flow into customer matching as the queue processes them. Results still require publication and customer eligibility.

Filters cover query, roles/company, geography, workplace, employment, seniority, discovery window and salary where supported. Multiple locations must not duplicate jobs. Suggestions/facets/recent feeds are separate bounded reads. Sorting options and bounds come from the shared parser; malformed/repeated/oversized parameters are validated rather than interpolated into SQL. Existing migrations define search, trigram, eligibility and discovery indexes; inspect actual EXPLAIN plans before adding speculative indexes.

## Personalized ranking

server/customer/matching.ts getPersonalizedRecommendations loads own profile/preferences and current customer_matching_settings. It resolves role mappings, related roles/families/custom titles/categories and effective remote geography. Explicit location conflicts are excluded; unknown values may move to broader results rather than count as exact compatibility.

Default weights in src/shared/jobs-discovery.ts: role 40, location 25, workplace 15, employment 10, experience 5 and freshness 5. Freshness points are 5 within 24 hours, 4 within three days, 3 within seven, 2 within fourteen and 1 within thirty. Related-role factor 0.7, family 0.55, category 0.35, custom-title 0.85, minimum recommendation score 25. Database-configured values can differ.

The code accumulates totalEarned and totalApplicable for relevant preference dimensions and returns round((earned/applicable) × 1000) / 10. Freshness is capped at its weight. Below-threshold matches are removed when more than freshness applies. Exact and broader groups are separate. Tie breaks are score descending, discovery timestamp descending, UUID descending. Result explanations are deduplicated and limited to four. Cursor pagination is opaque; do not construct it in the UI.

Persona A design/US/UK and Persona B senior engineering/Canada/Germany should rank genuinely supported roles/location/workplace. Persona C entry-level India must not receive US-only remote as confirmed compatible. Persona D unrestricted/open roles follows flexible recent behavior. These requirements are controlled fixtures in the customer suites, not an independent human relevance study.

To change ranking: inspect the factor branches, relevant SQL candidate bounds and shared weights validator together, add a discrimination/geographic test, compare deterministic ordering and remeasure query plans. Do not alter only UI labels or silently broaden hard geography constraints.


```mermaid
flowchart TB
 request["Authenticated recommended feed"]:::ui --> prefs[(Own roles and preferences)]:::db
 prefs --> eligible["Bounded eligible candidates"]:::service
 eligible --> geo{Explicit remote geography compatible?}:::service
 geo -->|No| exclude["Exclude geographic conflict"]:::error
 geo -->|Yes or unknown| rank["Weighted role - location - workplace - employment - experience - freshness"]:::service
 rank --> normalize["Earned divided by applicable weights"]:::service
 normalize --> tiers["Separate exact and broader groups"]:::service
 tiers --> sort["Score desc - discovery desc - ID desc"]:::service
 sort --> output["Opaque cursor and up to four reasons"]:::ui
 classDef ui fill:#e7f0ff,stroke:#4d7ec4,color:#111;
 classDef service fill:#f0e8fc,stroke:#8d72ab,color:#111;
 classDef external fill:#fff0e1,stroke:#bc8650,color:#111;
 classDef db fill:#e4f3e8,stroke:#62a47c,color:#111;
 classDef worker fill:#fff4d5,stroke:#c2a45b,color:#111;
 classDef error fill:#fbe7e7,stroke:#bd6b6b,color:#111;
 classDef infra fill:#eceff2,stroke:#87929d,color:#111;
```
