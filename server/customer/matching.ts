import type { Pool } from "pg";
import type { AuthenticatedUser } from "../authorization.ts";
import {
  defaultCustomerMatchingWeights,
  getFixedDailyWindow,
  type CustomerJobCardItem,
  type CustomerMatchingWeights,
  type CustomerRecommendationsResponse,
} from "../../src/shared/jobs-discovery.ts";
import {
  countryNameFromCode,
  CUSTOMER_ELIGIBLE_SQL,
  mapRowToCustomerJobCard,
} from "./eligibility.ts";
import { createCustomerRepository } from "./repository.ts";
import { recordCustomerSearchEvent, searchPublicJobs } from "./search.ts";

const SENIORITY_RANK: Record<string, number> = {
  internship: 0,
  entry: 1,
  junior: 2,
  mid: 3,
  senior: 4,
  lead: 5,
  staff: 5,
  manager: 5,
  principal: 6,
  director: 6,
  executive: 7,
};

const REGION_COUNTRY_SETS: Record<string, Set<string>> = {
  europe: new Set([
    "AT",
    "BE",
    "BG",
    "CH",
    "CY",
    "CZ",
    "DE",
    "DK",
    "EE",
    "ES",
    "FI",
    "FR",
    "GB",
    "GR",
    "HR",
    "HU",
    "IE",
    "IS",
    "IT",
    "LT",
    "LU",
    "LV",
    "MT",
    "NL",
    "NO",
    "PL",
    "PT",
    "RO",
    "SE",
    "SI",
    "SK",
    "UA",
  ]),
  eu: new Set([
    "AT",
    "BE",
    "BG",
    "CY",
    "CZ",
    "DE",
    "DK",
    "EE",
    "ES",
    "FI",
    "FR",
    "GR",
    "HR",
    "HU",
    "IE",
    "IT",
    "LT",
    "LU",
    "LV",
    "MT",
    "NL",
    "PL",
    "PT",
    "RO",
    "SE",
    "SI",
    "SK",
  ]),
  emea: new Set([
    "AE",
    "AT",
    "BE",
    "BG",
    "CH",
    "CY",
    "CZ",
    "DE",
    "DK",
    "EE",
    "EG",
    "ES",
    "FI",
    "FR",
    "GB",
    "GR",
    "HR",
    "HU",
    "IE",
    "IL",
    "IS",
    "IT",
    "KE",
    "LT",
    "LU",
    "LV",
    "MT",
    "NG",
    "NL",
    "NO",
    "PL",
    "PT",
    "QA",
    "RO",
    "SA",
    "SE",
    "SI",
    "SK",
    "TR",
    "UA",
    "ZA",
  ]),
  "north america": new Set(["US", "CA", "MX"]),
  namer: new Set(["US", "CA", "MX"]),
  apac: new Set([
    "AU",
    "BD",
    "CN",
    "HK",
    "ID",
    "IN",
    "JP",
    "KR",
    "MY",
    "NZ",
    "PH",
    "PK",
    "SG",
    "TH",
    "TW",
    "VN",
  ]),
  asia: new Set([
    "BD",
    "CN",
    "HK",
    "ID",
    "IN",
    "JP",
    "KR",
    "MY",
    "PH",
    "PK",
    "SG",
    "TH",
    "TW",
    "VN",
  ]),
  latam: new Set(["AR", "BR", "CL", "CO", "CR", "EC", "MX", "PE", "UY"]),
};

function matchesRemoteRegion(
  jobRegions: string[],
  prefRegions: string[],
  prefCountries: string[],
): boolean {
  for (const rawReg of jobRegions) {
    const reg = rawReg.toLowerCase().trim();
    if (!reg) continue;
    if (prefRegions.includes(reg)) return true;
    const countrySet = REGION_COUNTRY_SETS[reg];
    if (countrySet && prefCountries.some((c) => countrySet.has(c))) {
      return true;
    }
  }
  return false;
}

function normalizePhraseText(value: string): string {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function containsWordPhrase(haystack: string, needle: string): boolean {
  const cleanHay = ` ${normalizePhraseText(haystack)} `;
  const cleanNeedle = normalizePhraseText(needle);
  if (!cleanNeedle) return false;
  return cleanHay.includes(` ${cleanNeedle} `);
}

export async function loadCustomerMatchingConfig(pool: Pool): Promise<{
  version: number;
  weights: CustomerMatchingWeights;
}> {
  try {
    const { rows } = await pool.query(
      "select version, weights from public.customer_matching_settings where id = true",
    );
    if (rows[0]) {
      return {
        version: Number(rows[0].version),
        weights: {
          ...defaultCustomerMatchingWeights,
          ...(rows[0].weights as Partial<CustomerMatchingWeights>),
        },
      };
    }
  } catch {
    // Graceful fallback if table unavailable in partial snapshot
  }
  return { version: 1, weights: defaultCustomerMatchingWeights };
}

export async function getPersonalizedRecommendations(
  pool: Pool,
  user: AuthenticatedUser,
  options?: { limit?: number; offset?: number },
): Promise<CustomerRecommendationsResponse> {
  const limit = Math.max(1, Math.min(50, Math.floor(options?.limit ?? 20)));
  const offset = Math.max(0, Math.min(1000, Math.floor(options?.offset ?? 0)));

  const repository = createCustomerRepository(pool);
  const [{ profile, preferences }, { version, weights }] = await Promise.all([
    repository.getFullState(user),
    loadCustomerMatchingConfig(pool),
  ]);

  const hasRolePref =
    preferences.open_to_any_role || preferences.roles.length > 0;
  const hasLocationPref =
    preferences.open_to_any_location || preferences.locations.length > 0;
  const hasWorkplacePref = preferences.workplace_types.length > 0;
  const hasEmploymentPref = preferences.employment_types.length > 0;
  const hasExperiencePref = preferences.experience_level !== "open";

  const hasMeaningfulPreferences =
    preferences.roles.length > 0 ||
    preferences.locations.length > 0 ||
    preferences.workplace_types.length > 0 ||
    preferences.employment_types.length > 0 ||
    preferences.experience_level !== "open" ||
    preferences.open_to_any_role ||
    preferences.open_to_any_location;

  const loadRecentFallback = () =>
    searchPublicJobs(pool, {
      q: "",
      roles: [],
      categories: [],
      countries: [],
      regions: [],
      cities: [],
      workplaces: [],
      employments: [],
      seniorities: [],
      companies: [],
      discovered: "any",
      salaryMin: null,
      salaryCurrency: null,
      salaryPeriod: null,
      sort: "discovered",
      hasExplicitSort: false,
      limit: Math.min(limit, 8),
      cursor: null,
    });

  if (
    !hasMeaningfulPreferences ||
    (profile.onboarding_status !== "completed" &&
      !preferences.roles.length &&
      !preferences.open_to_any_role)
  ) {
    const recentFeed = await loadRecentFallback();
    return {
      mode: "general",
      exact_matches: [],
      broader_matches: [],
      recent_fallback: recentFeed.items,
      total_exact: 0,
      limit,
      next_cursor: null,
      has_more: false,
      applied_actions: [
        { label: "Complete job preferences", to: "/profile/preferences" },
        { label: "Explore all jobs", to: "/explore" },
      ],
      weights_version: version,
    };
  }

  // Load active taxonomy relationships to evaluate exact vs related vs same-family roles
  const prefNormalizedRoleIds = preferences.roles
    .map((r) => r.normalized_role_id)
    .filter((id): id is string => Boolean(id));
  const customRoleTerms = preferences.roles
    .map((r) => r.custom_role_text)
    .filter((txt): txt is string => Boolean(txt));

  const relatedRoleWeights = new Map<string, number>();
  const sameFamilyRoleIds = new Set<string>();
  const prefCategoryIds = new Set<string>();

  if (prefNormalizedRoleIds.length > 0) {
    const [prefRolesRes, relsRes, familyRolesRes] = await Promise.all([
      pool.query(
        `select id, category_id, role_family, settings
         from public.job_roles
         where id = any($1::text[]) and is_enabled`,
        [prefNormalizedRoleIds],
      ),
      pool.query(
        `select rr.role_id, rr.related_role_id, rr.weight,
                coalesce((src.settings->>'related_threshold')::int, 70) as threshold
         from public.role_relationships rr
         join public.job_roles src on src.id = rr.role_id and src.is_enabled
         join public.job_roles dst on dst.id = rr.related_role_id and dst.is_enabled
         where rr.role_id = any($1::text[])
           and rr.is_enabled`,
        [prefNormalizedRoleIds],
      ),
      pool.query(
        `select other.id
         from public.job_roles src
         join public.job_roles other
           on other.role_family = src.role_family
          and other.category_id = src.category_id
          and other.id <> src.id
          and other.is_enabled
         where src.id = any($1::text[]) and src.is_enabled`,
        [prefNormalizedRoleIds],
      ),
    ]);

    for (const r of prefRolesRes.rows) {
      prefCategoryIds.add(String(r.category_id));
    }
    for (const rel of relsRes.rows) {
      if (Number(rel.weight) >= Number(rel.threshold)) {
        const dst = String(rel.related_role_id);
        const factor = (Number(rel.weight) / 100) * weights.related_role_factor;
        relatedRoleWeights.set(
          dst,
          Math.max(relatedRoleWeights.get(dst) ?? 0, factor),
        );
      }
    }
    for (const row of familyRolesRes.rows) {
      sameFamilyRoleIds.add(String(row.id));
    }
  }

  const prefNormalizedSet = new Set(prefNormalizedRoleIds);
  const wpStrict =
    hasWorkplacePref && !preferences.workplace_types.includes("flexible");
  const empStrict =
    hasEmploymentPref &&
    !preferences.employment_types.includes("no_preference");
  const locStrict =
    hasLocationPref &&
    !preferences.open_to_any_location &&
    preferences.locations.length > 0;

  // Pre-filter candidate pool cleanly in PostgreSQL using indexes
  const sqlValues: unknown[] = [];
  const push = (val: unknown) => {
    sqlValues.push(val);
    return `$${sqlValues.length}`;
  };

  const conditions: string[] = [CUSTOMER_ELIGIBLE_SQL];

  if (wpStrict) {
    const allowedWp = [...new Set([...preferences.workplace_types, "unknown"])];
    const pWp = push(allowedWp);
    conditions.push(`e.workplace_type = any(${pWp}::text[])`);
  }

  if (empStrict) {
    const allowedEmp = [
      ...new Set([
        ...preferences.employment_types,
        "unknown",
        ...(preferences.employment_types.includes("full_time")
          ? ["contract"]
          : []),
      ]),
    ];
    const pEmp = push(allowedEmp);
    conditions.push(`e.employment_type = any(${pEmp}::text[])`);
  }

  if (
    !preferences.open_to_any_role &&
    (prefNormalizedRoleIds.length > 0 || customRoleTerms.length > 0)
  ) {
    const expandedCandidateRoles = [
      ...new Set([
        ...prefNormalizedRoleIds,
        ...relatedRoleWeights.keys(),
        ...sameFamilyRoleIds,
      ]),
    ];
    const roleOrParts: string[] = [];
    if (expandedCandidateRoles.length > 0) {
      const pRoles = push(expandedCandidateRoles);
      roleOrParts.push(`e.normalized_role_id = any(${pRoles}::text[])`);
      roleOrParts.push(
        `exists (select 1 from public.job_role_mappings rm where rm.job_id = j.id and rm.role_id = any(${pRoles}::text[]))`,
      );
    }
    if (prefCategoryIds.size > 0) {
      const pCats = push([...prefCategoryIds]);
      roleOrParts.push(`e.job_category_id = any(${pCats}::text[])`);
    }
    if (customRoleTerms.length > 0) {
      const customPatterns = customRoleTerms.map(
        (t) => `%${normalizePhraseText(t).replace(/[\\%_]/g, "\\$&")}%`,
      );
      const pCustom = push(customPatterns);
      roleOrParts.push(
        `regexp_replace(lower(e.title_normalized), '[^[:alnum:]]+', ' ', 'g') ilike any(${pCustom}::text[])`,
      );
    }
    if (roleOrParts.length > 0) {
      conditions.push(`(${roleOrParts.join(" or ")})`);
    }
  }

  const prefCountries = [
    ...new Set(preferences.locations.map((l) => l.country_code)),
  ];
  const prefRegions = [
    ...new Set(
      preferences.locations
        .map((l) => l.state_or_region?.toLowerCase())
        .filter((v): v is string => Boolean(v)),
    ),
  ];
  const prefCities = [
    ...new Set(
      preferences.locations
        .map((l) => l.city?.toLowerCase())
        .filter((v): v is string => Boolean(v)),
    ),
  ];

  if (!preferences.open_to_any_location && preferences.locations.length > 0) {
    const locPreParts: string[] = [
      `e.workplace_type = 'remote' and coalesce(e.remote_eligibility, j.remote_eligibility) in ('worldwide', 'unknown', 'country_restricted', 'region_restricted', 'location_restricted')`,
    ];
    if (prefCountries.length > 0) {
      const pC = push(prefCountries);
      locPreParts.push(
        `exists (select 1 from public.job_effective_locations l where l.job_id = j.id and l.country_code = any(${pC}::text[]))`,
      );
    }
    conditions.push(`(${locPreParts.join(" or ")})`);
  }

  const candidateRows = (
    await pool.query(
      `with picked as (
         select j.id
         from public.jobs j
         join public.companies c on c.id = j.company_id
         join public.job_effective_values e on e.job_id = j.id
         where ${conditions.join(" and ")}
         order by j.first_seen_at desc, j.id desc
         limit 800
       )
       select
         j.id,
         e.title_normalized as title,
         c.id as company_id,
         c.name as company_name,
         c.slug as company_slug,
         c.logo_url as company_logo_url,
         e.normalized_role_id,
         r.name as normalized_role_name,
         e.job_category_id,
         cat.name as job_category_name,
         e.data->'departments_normalized' as departments,
         e.data->'locations' as locations,
         e.workplace_type,
         coalesce(e.remote_eligibility, j.remote_eligibility) as remote_eligibility,
         case when jsonb_typeof(e.data->'remote_eligible_countries') = 'array'
              then e.data->'remote_eligible_countries'
              else to_jsonb(j.remote_eligible_countries)
         end as remote_eligible_countries,
         case when jsonb_typeof(e.data->'remote_eligible_regions') = 'array'
              then e.data->'remote_eligible_regions'
              else to_jsonb(j.remote_eligible_regions)
         end as remote_eligible_regions,
         e.employment_type,
         e.data->>'working_hours_type' as working_hours_type,
         e.seniority_level,
         e.data->'salary_ranges' as salary_ranges,
         left(nullif(btrim(e.data->>'description_text'), ''), 260) as description_excerpt,
         j.source_published_at,
         j.source_updated_at,
         j.first_seen_at as discovered_at,
         e.data->>'apply_url' as apply_url,
         coalesce((
           select array_agg(rm.role_id || ':' || rm.score::text)
           from public.job_role_mappings rm
           where rm.job_id = j.id
         ), '{}') as mapped_roles
       from picked p
       join public.jobs j on j.id = p.id
       join public.companies c on c.id = j.company_id
       join public.job_effective_values e on e.job_id = j.id
       join public.job_categories cat on cat.id = e.job_category_id
       left join public.job_roles r on r.id = e.normalized_role_id
       order by j.first_seen_at desc, j.id desc`,
      sqlValues,
    )
  ).rows;

  const exactItems: CustomerJobCardItem[] = [];
  const broaderItems: CustomerJobCardItem[] = [];
  const nowMs = Date.now();

  for (const row of candidateRows) {
    const reasons: string[] = [];
    let moveToBroader = false;
    let totalEarned = 0;
    let totalApplicable = 0;

    // 1. Role Evaluation
    const roleActive =
      hasRolePref &&
      !preferences.open_to_any_role &&
      (prefNormalizedSet.size > 0 || customRoleTerms.length > 0);
    if (roleActive) {
      totalApplicable += weights.role_weight;
      const jobRoleIds = new Set<string>();
      if (row.normalized_role_id)
        jobRoleIds.add(String(row.normalized_role_id));
      if (Array.isArray(row.mapped_roles)) {
        for (const pair of row.mapped_roles as string[]) {
          const roleId = pair.split(":")[0];
          if (roleId) jobRoleIds.add(roleId);
        }
      }

      let bestRoleFactor = 0;
      let roleReason = "";
      // Only the role the customer chose (or the title they typed) is a match.
      // Related, same-family and same-category roles are shown separately
      // under broader matches, named, so a Graphic Designer's main list is
      // not filled with Product or Motion Designer jobs.
      let chosenRole = false;
      const similarName = row.normalized_role_name
        ? String(row.normalized_role_name)
        : "";
      for (const jrId of jobRoleIds) {
        if (prefNormalizedSet.has(jrId)) {
          bestRoleFactor = Math.max(bestRoleFactor, 1);
          roleReason = "Matches your preferred role";
          chosenRole = true;
        } else if (relatedRoleWeights.has(jrId)) {
          const rf = relatedRoleWeights.get(jrId)!;
          if (rf > bestRoleFactor) {
            bestRoleFactor = rf;
            roleReason = similarName
              ? `Similar role: ${similarName}`
              : "Related to your selected role";
          }
        } else if (sameFamilyRoleIds.has(jrId)) {
          if (weights.family_role_factor > bestRoleFactor) {
            bestRoleFactor = weights.family_role_factor;
            roleReason = similarName
              ? `Similar role: ${similarName}`
              : "Related to your selected role";
          }
        }
      }

      if (!chosenRole && customRoleTerms.length > 0) {
        for (const customTerm of customRoleTerms) {
          if (containsWordPhrase(String(row.title), customTerm)) {
            bestRoleFactor = Math.max(
              bestRoleFactor,
              weights.custom_title_factor,
            );
            roleReason = "Matches your preferred role";
            chosenRole = true;
          }
        }
      }
      if (!chosenRole) moveToBroader = true;

      if (
        bestRoleFactor === 0 &&
        row.job_category_id &&
        prefCategoryIds.has(String(row.job_category_id))
      ) {
        bestRoleFactor = weights.category_role_factor;
        roleReason = "In your target job category";
        moveToBroader = true;
      }

      if (bestRoleFactor === 0) {
        continue; // Unrelated role rejected
      }
      totalEarned += weights.role_weight * bestRoleFactor;
      if (roleReason) reasons.push(roleReason);
    } else if (preferences.open_to_any_role) {
      // Unrestricted preference: remove role denominator weight so no penalty applies
    }

    // 2. Location & Remote Geographic Eligibility Evaluation
    if (locStrict) {
      totalApplicable += weights.location_weight;
      const locs = Array.isArray(row.locations)
        ? (row.locations as Record<string, any>[])
        : [];
      let locFactor = 0;
      let locConflict = false;
      let locUncertain = false;

      const remElig = String(row.remote_eligibility ?? "unknown");
      const remCountries = Array.isArray(row.remote_eligible_countries)
        ? (row.remote_eligible_countries as string[])
        : [];
      const remRegions = Array.isArray(row.remote_eligible_regions)
        ? (row.remote_eligible_regions as string[]).map((x) => x.toLowerCase())
        : [];

      if (
        row.workplace_type === "remote" &&
        remElig === "country_restricted" &&
        remCountries.length > 0
      ) {
        if (remCountries.some((code) => prefCountries.includes(code))) {
          locFactor = 0.9;
          reasons.push(
            `Available in ${remCountries
              .filter((code) => prefCountries.includes(code))
              .slice(0, 2)
              .map(countryNameFromCode)
              .join(", ")}`,
          );
        } else {
          locConflict = true;
        }
      } else if (
        row.workplace_type === "remote" &&
        remElig === "region_restricted" &&
        remRegions.length > 0
      ) {
        if (matchesRemoteRegion(remRegions, prefRegions, prefCountries)) {
          locFactor = 0.85;
          reasons.push("Available in your preferred region");
        } else {
          locConflict = true;
        }
      } else {
        // Check physical locations (pick best match without overcounting multi-location jobs)
        for (const loc of locs) {
          const cCode = String(loc.country_code ?? "").toUpperCase();
          const cCity = String(loc.city ?? "").toLowerCase();
          const cRegion = String(loc.state_or_region ?? "").toLowerCase();

          for (const prefLoc of preferences.locations) {
            if (prefLoc.location_type === "city" && prefLoc.city) {
              if (
                cCode === prefLoc.country_code &&
                cCity === prefLoc.city.toLowerCase()
              ) {
                locFactor = Math.max(locFactor, 1);
              }
            } else if (
              prefLoc.location_type === "region" &&
              prefLoc.state_or_region
            ) {
              if (
                cCode === prefLoc.country_code &&
                cRegion === prefLoc.state_or_region.toLowerCase()
              ) {
                locFactor = Math.max(locFactor, 0.92);
              }
            } else if (cCode && cCode === prefLoc.country_code) {
              locFactor = Math.max(locFactor, 0.88);
            }
          }
        }

        if (locFactor === 0 && row.workplace_type === "remote") {
          if (remElig === "worldwide") {
            locFactor = 1;
            reasons.push("Confirmed worldwide remote match");
          } else {
            // unknown or location_restricted without matching physical location
            locUncertain = true;
            locFactor = 0.35;
          }
        } else if (locFactor === 0) {
          locConflict = true;
        } else {
          reasons.push("Available in your preferred location");
        }
      }

      if (locConflict) {
        continue; // Explicit geographic restriction conflict excluded strictly
      }
      if (locUncertain) {
        moveToBroader = true;
        reasons.push("Remote location eligibility is unclear");
      }
      if (
        locFactor === 0 &&
        !locUncertain &&
        prefCities.length + prefCountries.length > 0
      ) {
        continue;
      }
      totalEarned += weights.location_weight * locFactor;
    }

    // 3. Workplace Compatibility Evaluation
    if (wpStrict) {
      totalApplicable += weights.workplace_weight;
      const jobWp = String(row.workplace_type ?? "unknown");
      if (preferences.workplace_types.includes(jobWp as any)) {
        totalEarned += weights.workplace_weight;
        if (jobWp === "remote") {
          reasons.push("Matches your remote work preference");
        } else if (jobWp === "hybrid") {
          reasons.push("Matches your hybrid work preference");
        } else if (jobWp === "onsite") {
          reasons.push("Matches your onsite work preference");
        }
      } else if (jobWp === "unknown") {
        totalEarned += weights.workplace_weight * 0.4;
        moveToBroader = true;
      } else {
        continue; // Strict workplace conflict excluded
      }
    }

    // 4. Employment Compatibility Evaluation
    if (empStrict) {
      totalApplicable += weights.employment_weight;
      const jobEmp = String(row.employment_type ?? "unknown");
      const workingHours = String(row.working_hours_type ?? "unknown");
      if (preferences.employment_types.includes(jobEmp as any)) {
        totalEarned += weights.employment_weight;
        reasons.push("Matches your preferred employment type");
      } else if (
        jobEmp === "contract" &&
        preferences.employment_types.includes("full_time") &&
        workingHours === "full_time"
      ) {
        totalEarned += weights.employment_weight * 0.6;
        moveToBroader = true;
      } else if (jobEmp === "unknown") {
        totalEarned += weights.employment_weight * 0.45;
        moveToBroader = true;
      } else {
        continue; // Strict employment conflict excluded
      }
    }

    // 5. Experience Compatibility Evaluation
    if (hasExperiencePref) {
      totalApplicable += weights.experience_weight;
      const jobSen = String(row.seniority_level ?? "unknown");
      if (jobSen === preferences.experience_level) {
        totalEarned += weights.experience_weight;
        reasons.push("Matches your experience level");
      } else if (jobSen === "unknown") {
        totalEarned += weights.experience_weight * 0.5;
      } else {
        const custRank = SENIORITY_RANK[preferences.experience_level] ?? 3;
        const jobRank = SENIORITY_RANK[jobSen] ?? 3;
        const diff = Math.abs(custRank - jobRank);
        if (diff <= 1) {
          totalEarned += weights.experience_weight * 0.65;
        } else if (diff >= 3) {
          totalEarned += weights.experience_weight * 0.1;
          moveToBroader = true;
        } else {
          totalEarned += weights.experience_weight * 0.35;
        }
      }
    }

    // 6. Freshness Secondary Score
    totalApplicable += weights.freshness_weight;
    const discMs =
      row.discovered_at instanceof Date
        ? row.discovered_at.getTime()
        : Date.parse(String(row.discovered_at));
    const ageHours = Math.max(0, (nowMs - discMs) / 3_600_000);
    const dailyWindow = getFixedDailyWindow(new Date(nowMs));
    let freshnessPoints = 0;
    if (
      discMs >= dailyWindow.start.getTime() &&
      discMs < dailyWindow.end.getTime()
    ) {
      freshnessPoints = weights.freshness_24h;
      reasons.push("Recently discovered");
    } else if (ageHours <= 72) {
      freshnessPoints = weights.freshness_3d;
      reasons.push("Recently discovered");
    } else if (ageHours <= 24 * 7) {
      freshnessPoints = weights.freshness_7d;
    } else if (ageHours <= 24 * 14) {
      freshnessPoints = weights.freshness_14d;
    } else if (ageHours <= 24 * 30) {
      freshnessPoints = weights.freshness_30d;
    }
    const cappedFreshness = Math.min(weights.freshness_weight, freshnessPoints);
    totalEarned += cappedFreshness;

    const normalizedScore =
      totalApplicable > 0
        ? Math.round((totalEarned / totalApplicable) * 1000) / 10
        : 0;

    if (
      normalizedScore < weights.min_recommendation_score &&
      totalApplicable > weights.freshness_weight
    ) {
      continue;
    }

    const card = mapRowToCustomerJobCard({
      ...row,
      match_reasons: [...new Set(reasons)].slice(0, 4),
      match_score: normalizedScore,
    });

    if (moveToBroader) {
      broaderItems.push(card);
    } else {
      exactItems.push(card);
    }
  }

  const deterministicCompare = (
    a: CustomerJobCardItem,
    b: CustomerJobCardItem,
  ) => {
    const scoreDiff = (b.match_score ?? 0) - (a.match_score ?? 0);
    if (scoreDiff !== 0) return scoreDiff;
    const tsDiff = Date.parse(b.discovered_at) - Date.parse(a.discovered_at);
    if (tsDiff !== 0) return tsDiff;
    return b.id.localeCompare(a.id);
  };

  exactItems.sort(deterministicCompare);
  broaderItems.sort(deterministicCompare);

  const pagedExact = exactItems.slice(offset, offset + limit);
  const hasMore = offset + limit < exactItems.length;
  const nextCursor = hasMore
    ? Buffer.from(JSON.stringify({ offset: offset + limit }), "utf8").toString(
        "base64url",
      )
    : null;

  const actions: { label: string; to: string }[] = [
    { label: "Explore all jobs", to: "/explore" },
    { label: "Update preferred roles", to: "/profile/preferences" },
  ];
  if (
    exactItems.length < 3 &&
    preferences.locations.length > 0 &&
    !preferences.open_to_any_location
  ) {
    actions.push({
      label: "Expand preferred locations",
      to: "/profile/preferences",
    });
  }
  if (
    exactItems.length < 3 &&
    preferences.workplace_types.length === 1 &&
    preferences.workplace_types[0] === "remote"
  ) {
    actions.push({ label: "Include hybrid jobs", to: "/profile/preferences" });
  }

  void recordCustomerSearchEvent(pool, {
    eventType: "recommendation_viewed",
    userId: user.id,
    filterMeta: {
      roles: prefNormalizedRoleIds.length + customRoleTerms.length,
      locations: preferences.locations.length,
      exact_count: exactItems.length,
      broader_count: broaderItems.length,
    },
    resultCount: exactItems.length,
  });

  const recentFallbackItems =
    exactItems.length === 0 ? (await loadRecentFallback()).items : [];

  return {
    mode: "personalized",
    exact_matches: pagedExact,
    broader_matches: broaderItems.slice(0, 10),
    recent_fallback: recentFallbackItems,
    total_exact: exactItems.length,
    limit,
    next_cursor: nextCursor,
    has_more: hasMore,
    applied_actions: actions,
    weights_version: version,
  };
}
