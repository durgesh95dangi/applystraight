# Historical document: JOB_MATCHING_RULES.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](JOB_MATCHING_RULES.md.original.txt).

---

# Personalized Job Matching Rules — Step 14

## 1. Admin-Configurable Weights (`public.customer_matching_settings`)
Matching weights live in the singleton `public.customer_matching_settings` table (versioned, guarded by `directapply_auth.guard_customer_matching_settings_write()` for verified admins only, editable via `GET / PATCH /api/admin/intelligence/matching`). Proposed initial defaults:

| Dimension | Default Weight / Value |
| --- | --- |
| `role_weight` | `40` |
| `location_weight` | `25` |
| `workplace_weight` | `15` |
| `employment_weight` | `10` |
| `experience_weight` | `5` |
| `freshness_weight` | `5` (`freshness_24h`: 5, `freshness_3d`: 4, `freshness_7d`: 3, `freshness_14d`: 2, `freshness_30d`: 1) |
| Taxonomy factors | `related_role_factor`: `0.70`, `family_role_factor`: `0.55`, `category_role_factor`: `0.35`, `custom_title_factor`: `0.85` |
| `min_recommendation_score` | `25` |

Scores normalize across **active preference dimensions** (`totalEarned / totalApplicable * 100`), so `open_to_any_role`, `open_to_any_location`, `workplace_types: ['flexible']`, `employment_types: ['no_preference']`, or `experience_level: 'open'` never penalize matching candidates.

## 2. Role Matching Hierarchy
- **Exact Role (`1.0x`):** Job's `normalized_role_id` or `job_role_mappings.role_id` matches a selected role -> `"Matches your preferred role"`.
- **Custom Title (`custom_title_factor`, `0.85x`):** Word-boundary phrase match against normalized title for custom free-text role preferences -> `"Matches your preferred role"`.
- **Related Role (`weight/100 * related_role_factor`):** Enabled `public.role_relationships` edge meeting threshold -> `"Related to your selected role"`.
- **Same Role Family (`family_role_factor`, `0.55x`):** Shares `role_family` & `category_id` -> `"Related to your selected role"`.
- **Same Category Fallback (`category_role_factor`, `0.35x`):** Placed separately in `broader_matches` (`"In your target job category"`). Unrelated roles are rejected.

## 3. Geographic, Remote & Constraint Separation
Geographic rules enforce **zero false-positive remote promises**:
1. **Country-Restricted Remote (`e.remote_eligibility = 'country_restricted'`):** Authoritative country allowlist (`e.data->'remote_eligible_countries'` / `j.remote_eligible_countries`). A US-only remote job (`['US']`) is **strictly excluded** from both `exact_matches` and `broader_matches` for a customer seeking India (`IN`).
2. **Region-Restricted Remote (`e.remote_eligibility = 'region_restricted'`):** Matches explicit region strings OR verified macro-region memberships (`Europe` / `EU` / `EMEA`, `North America` / `NAMER`, `APAC` / `Asia`, `LATAM`); non-overlapping regions (e.g., `North America` for an India user) are strictly excluded.
3. **Worldwide Remote (`e.remote_eligibility = 'worldwide'`):** Full geographic match (`"Confirmed worldwide remote match"`).
4. **Physical Locations (`job_effective_locations`):** Picks the highest single match across multi-location listings (City `1.0x`, State/Region `0.92x`, Country `0.88x`) without over-crediting duplicate offices.
5. **Unknown / Location-Restricted Remote (`unknown`, `location_restricted` without office match):** Placed **separately inside `broader_matches`** with transparent reason `"Remote location eligibility is unclear"` rather than polluting `exact_matches`.
6. **Strict Workplace & Employment Exclusions:** Explicit conflicts (e.g., `onsite`-only when customer wants `remote`, or `internship`/`part_time` when customer wants `full_time`) are rejected. `unknown` workplace/employment or `contract` jobs with `working_hours_type = 'full_time'` are placed safely in `broader_matches`.
7. **Incomplete Onboarding / General Mode:** Returns `mode: "general"` with live `recent_fallback` from PostgreSQL and actionable calls to complete preferences (`Apply preferences`, `Explore all jobs`).
