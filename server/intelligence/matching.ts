import type { Pool } from "pg";
import type { IntelligenceConfig } from "../../src/shared/intelligence.ts";
import { eligibleRoles } from "./engine.ts";
import { invalid, pageNumber } from "./repository.ts";
export type MatchingPreferences = {
  role_ids: string[];
  skill_ids?: string[];
  experience_levels?: string[];
  country_codes?: string[];
  employment_types?: string[];
  workplace_types?: string[];
  page?: number;
};
// Reusable server service for future onboarding/feed endpoints. All mandatory
// filters apply after profession eligibility; shared skills only improve rank.
export async function findMatchingJobs(
  pool: Pool,
  config: IntelligenceConfig,
  preferences: MatchingPreferences,
) {
  for (const key of [
    "role_ids",
    "skill_ids",
    "experience_levels",
    "country_codes",
    "employment_types",
    "workplace_types",
  ] as const) {
    const values = preferences[key];
    if (
      values !== undefined &&
      (!Array.isArray(values) ||
        values.length > 100 ||
        values.some((v) => typeof v !== "string" || !v.trim() || v.length > 80))
    )
      invalid("Use bounded lists of matching preferences.");
  }
  if (!preferences.role_ids?.length)
    invalid("Select at least one standardized profession.");
  const page = pageNumber(preferences.page ?? 1),
    eligible = eligibleRoles(config, preferences.role_ids);
  if (!eligible.size)
    return { rows: [], total: 0, page, page_size: 25, eligible_roles: [] };
  const roleIds = [...eligible.keys()],
    weights = roleIds.map((id) => eligible.get(id));
  const values = [
    roleIds,
    weights,
    preferences.skill_ids ?? [],
    preferences.experience_levels ?? [],
    preferences.country_codes ?? [],
    preferences.employment_types ?? [],
    preferences.workplace_types ?? [],
  ];
  const from = `from public.jobs j join public.companies c on c.id=j.company_id join public.job_classifications cl on cl.job_id=j.id join public.job_effective_values e on e.job_id=j.id
 join lateral(select max(v.weight) relevance from public.job_role_mappings m join unnest($1::text[],$2::int[]) v(role_id,weight) on v.role_id=m.role_id where m.job_id=j.id) eligible on eligible.relevance is not null
 where j.is_customer_eligible and c.status='active' and cl.status in ('classified','manual')
 and (cardinality($4::text[])=0 or e.seniority_level=any($4))
 and (cardinality($5::text[])=0 or exists(select 1 from public.job_effective_locations l where l.job_id=j.id and l.country_code=any($5)))
 and (cardinality($6::text[])=0 or e.employment_type=any($6))
 and (cardinality($7::text[])=0 or e.workplace_type=any($7))`;
  // Reference skill IDs in both queries so parameter types stay identical.
  const total = Number(
    (
      await pool.query(
        `select count(*)::int total ${from} and cardinality($3::text[])>=0`,
        values,
      )
    ).rows[0].total,
  );
  const rows = (
    await pool.query(
      `select j.id,j.title_original,e.title_normalized,c.name company_name,e.data->>'apply_url' apply_url,eligible.relevance,
 (select count(*)::int from public.job_skills s where s.job_id=j.id and s.skill_id=any($3::text[])) compatible_skills ${from}
 order by eligible.relevance desc,compatible_skills desc,j.first_seen_at desc,j.id limit 25 offset $8`,
      [...values, (page - 1) * 25],
    )
  ).rows;
  return { rows, total, page, page_size: 25, eligible_roles: roleIds };
}
