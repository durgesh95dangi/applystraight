# PostgreSQL search and deterministic matching

Explore parses URL state with src/shared/jobs-discovery.ts parseCustomerSearchParams. server/customer/search.ts searchPublicJobs builds bounded parameterized PostgreSQL queries over the public eligibility projection. Search uses the implemented full-text/trigram/alias strategy and effective fields; no vector database, external search cluster or AI ranker is required.

Administrator role aliases and classification rules assign stable role IDs to jobs through `job_role_mappings`. Customer onboarding stores those same standardized role IDs; personalized recommendations evaluate both the effective primary role and mapped roles. When classification configuration changes, the worker automatically sweeps stale active jobs, so existing jobs flow into customer matching as the queue processes them. Results still require publication and customer eligibility.

Filters cover query, roles/company, geography, workplace, employment, seniority, discovery window and salary where supported. Multiple locations must not duplicate jobs. Suggestions/facets/recent feeds are separate bounded reads. Sorting options and bounds come from the shared parser; malformed/repeated/oversized parameters are validated rather than interpolated into SQL. Existing migrations define search, trigram, eligibility and discovery indexes; inspect actual EXPLAIN plans before adding speculative indexes.

## Jobs page order and matching (2 January 2027)

- **Filters:** `country` and `experience` are filters of `/api/jobs`. A remote job limited to other countries is left out. It is shown as open to a country only when the company says so, or names a region with that country or the whole world (`regions.ts`). A remote job that names no country stays in the list, and its card says that the company does not say which countries.
- **Experience:** each answer maps to levels in `EXPERIENCE_BAND_LEVELS`; senior and lead jobs are not in the "3 to 5 years" list. When the company gives no level, the job stays and its card says so.
- **Order:** best fit first, then newest. `match-reasons.ts` writes the "Matches:" line from the filters a job passed, and only from what the company says.
- **Places:** Bangalore and Bengaluru are one city, and street addresses are cut to the city (`src/shared/job-text.ts`).
- **One card per opening:** postings of one opening in several cities are one card with "N locations" (`sameJobs` and `customerCardsSql` in `duplicates.ts`). Every posting keeps its own page.
- **Hide and "Not relevant":** hidden jobs leave the person's list; words found only in refused titles move similar jobs down, words of saved jobs move them up (`signals.ts`).
- **Related jobs:** the same stored role tag, one card per opening, other companies, at most two per company.

## Personalized ranking

server/customer/matching.ts getPersonalizedRecommendations loads own profile/preferences and current customer_matching_settings. It resolves role mappings, related roles/families/custom titles/categories and effective remote geography. Explicit location conflicts are excluded; unknown values may move to broader results rather than count as exact compatibility.

Default weights in src/shared/jobs-discovery.ts: role 40, location 25, workplace 15, employment 10, experience 5 and freshness 5. Freshness points are 5 within 24 hours, 4 within three days, 3 within seven, 2 within fourteen and 1 within thirty. Related-role factor 0.7, family 0.55, category 0.35, custom-title 0.85, minimum recommendation score 25. Database-configured values can differ.

The code accumulates totalEarned and totalApplicable for relevant preference dimensions and returns round((earned/applicable) × 1000) / 10. Freshness is capped at its weight. Below-threshold matches are removed when more than freshness applies. Exact and broader groups are separate. Order is latest found first (discovery date, the only date customers see), then score descending, UUID descending. Explore's default sort is "discovered", labelled "Latest". The company posted-date ("published") sort was removed for customers on 16 Dec 2026 because not every method supplies a posted date; old `sort=published` links fall back to the default. The posted date stays stored and is shown in admin as "Posted on career page". Result explanations are deduplicated and limited to four. Cursor pagination is opaque; do not construct it in the UI.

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
 tiers --> sort["Shown date desc - score desc - discovery desc - ID desc"]:::service
 sort --> output["Opaque cursor and up to four reasons"]:::ui
 classDef ui fill:#e7f0ff,stroke:#4d7ec4,color:#111;
 classDef service fill:#f0e8fc,stroke:#8d72ab,color:#111;
 classDef external fill:#fff0e1,stroke:#bc8650,color:#111;
 classDef db fill:#e4f3e8,stroke:#62a47c,color:#111;
 classDef worker fill:#fff4d5,stroke:#c2a45b,color:#111;
 classDef error fill:#fbe7e7,stroke:#bd6b6b,color:#111;
 classDef infra fill:#eceff2,stroke:#87929d,color:#111;
```

## Same role in other places, never unrelated jobs (13 December 2026)

Whole role families and job categories are no longer used for "Jobs for you" (for a Management Consultant they brought in Executive Assistant, Facilities Manager and warehouse jobs). When a person has fewer than 3 matches in their chosen places, `matching.ts` runs a second pass without the location condition and returns the chosen role elsewhere as `elsewhere_matches` (remote first, up to 10). The personalized response no longer fills `recent_fallback` with newest jobs of any role. `/explore` shows "Jobs for you", then "<Role> jobs in other places", then "Similar roles" (opt-in adjacent roles), and a plain message when there are none ("No <Role> jobs in <places> right now…"). The onboarding role step shows open jobs per role from the same facet counts. Curated consulting links: migration `consulting_role_relationships_v1`.

## Stored role filter (13 December 2026)

Role filters on `/explore` (`server/customer/search.ts`) and "Jobs for you" (`server/customer/matching.ts`) now use only the stored role in `job_role_tags`, never the raw title, `job_role_mappings` secondary roles or automatic related roles. A chosen role covers its role group (Product Designer = Product, UI/UX, UX, UI, Interaction Designer). Adjacent roles are added only with `adjacent=1` (the "Also show … jobs" switch). Signed-in users' "All jobs" view defaults to their preferred roles. Custom role text is mapped to a role through the same rules; unknown text matches nothing. See [ROLE-RULES](ROLE-RULES.md).

## Short searches match titles (15 December 2026)

A search of up to 3 words matches the job title (`title_normalized`, `title_original`, or title words via `search_document @@ 'word:A'`), the stored role, the category or the company. Description text is searched from 4 words up. `job_effective_values.search_document` weights the title `A` and the description `C` (migration `20261215010000`). Reason: "designer" returned 401 jobs, mostly non-design roles mentioning designers in the description. Suggestion counts come from `countPublicJobs`, the same query the results page counts, with the current Explore filters applied. Customer lists only include jobs whose stored role is an enabled role.

## Places, copies and filter counts (23 December 2026)

**Places in the search box** (`server/customer/place-search.ts`). A country, state or city at the end or start of the search filters by place, and "remote" at either end is the remote filter. Only the other words are searched. "designer bengaluru" is designer jobs in Bengaluru, under either spelling (`CITY_NAMES`). A known city with no jobs gives 0 results, and Explore says "No jobs match …". A word that is in more job titles than places stays a word ("mobile engineer"). The full typed text still matches a title or company with those words. The `city=` filter still treats Bengaluru and Bangalore as two cities.

**Spelling mistakes.** Every word of 3 letters or more must be close to a word in the title or role (`FUZZY_WORD_SIMILARITY`), so one ignored word no longer brings in unrelated jobs. A single misspelled word ("desginer") finds nothing, as before.

**Copies of one job** (`server/customer/duplicates.ts`). Lists and counts use `customerListedSql`: `CUSTOMER_ELIGIBLE_SQL` without near copies. Two postings are one job when the company and cleaned title are equal, one covers every place and fact of the other, and the descriptions are at least 85% alike. The one with the most places stays. Nothing is written to the database, a copy's own page still opens, and pairs an admin dismissed stay apart. The list of copies is reloaded after 5 minutes or an admin change; until it is ready the last one is used. A failed load logs `jobs.duplicates_failed`.

**Filter counts.** `/api/jobs/filters` takes the same parameters as `/api/jobs`. Job type and location counts are for that list, each without its own selection, so a number is what the list shows after picking that option.

**Company search** matches a web address only from its start, so "ALTEN" no longer finds a company with those letters in the middle of its address.
