import {
  syncDefaults,
  type PublicationRequirements,
} from "../../src/shared/sync.ts";

/**
 * SQL condition (aliases: j = public.jobs, e = public.job_effective_values) for
 * the extra fields a job needs before sync auto-publishes it. Title, apply URL,
 * description and open/not-duplicate/not-blocked are always enforced through
 * j.effective_publication_valid.
 */
export function publicationRequirementSql(
  value: Partial<PublicationRequirements> | undefined,
) {
  const r = { ...syncDefaults.publication_requirements, ...(value ?? {}) };
  const parts = ["true"];
  if (r.role) parts.push("e.normalized_role_id is not null");
  if (r.location)
    parts.push(
      "(e.workplace_type='remote' or exists(select 1 from jsonb_array_elements(coalesce(e.data->'locations','[]'::jsonb)) l where l->>'location_type'='remote' or coalesce(l->>'country_code','')<>''))",
    );
  if (r.employment_type)
    parts.push("coalesce(e.employment_type,'unknown')<>'unknown'");
  if (r.seniority)
    parts.push("coalesce(e.seniority_level,'unknown')<>'unknown'");
  if (r.no_open_warnings)
    parts.push(
      "not exists(select 1 from public.job_review_issues i where i.job_id=j.id and i.status='open')",
    );
  return "(" + parts.join(" and ") + ")";
}

/** Per-requirement counts of active drafts held back, for the admin card. */
export function heldDraftCountsSql() {
  return `select count(*)::int drafts,
      count(*) filter(where not j.effective_publication_valid)::int missing_basics,
      count(*) filter(where e.normalized_role_id is null)::int missing_role,
      count(*) filter(where not (e.workplace_type='remote' or exists(select 1 from jsonb_array_elements(coalesce(e.data->'locations','[]'::jsonb)) l where l->>'location_type'='remote' or coalesce(l->>'country_code','')<>'')))::int missing_location,
      count(*) filter(where coalesce(e.employment_type,'unknown')='unknown')::int missing_employment_type,
      count(*) filter(where coalesce(e.seniority_level,'unknown')='unknown')::int missing_seniority,
      count(*) filter(where exists(select 1 from public.job_review_issues i where i.job_id=j.id and i.status='open'))::int open_warnings
    from public.jobs j join public.job_effective_values e on e.job_id=j.id
   where j.visibility_status='draft' and j.source_status='active' and j.published_at is null`;
}
