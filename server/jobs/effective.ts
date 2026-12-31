import type { PoolClient } from "pg";
import {
  overrideFields,
  type EffectiveData,
  type JobOverride,
} from "../../src/shared/job-management.ts";
import type { NormalizedJob } from "../../src/shared/normalization.ts";
import { sanitizeDescription } from "../normalization/description.ts";
import { validateNormalizedJob } from "../normalization/quality.ts";
import { validateUrl } from "../normalization/values.ts";
import { digest } from "./content.ts";
import { legacyRoleWarning } from "./admission.ts";
export type JobRow = Record<string, any>;
export const customerEligibility =
  "j.is_customer_eligible and c.status='active'";
export async function loadJobSources(
  client: Pick<PoolClient, "query">,
  ids: string[],
): Promise<JobRow[]> {
  return (
    await client.query(
      `select j.*,r.name normalized_role,cat.name job_category,c.name company_name,c.status company_status,c.logo_url company_logo_url,b.board_name,
 coalesce(l.items,'[]') locations,coalesce(d.departments,'[]') departments_normalized,coalesce(s.items,'[]') salary_ranges,
 coalesce(o.items,'[]') active_overrides,pe.data previous_effective_data,
 exists(select 1 from public.job_duplicate_candidates dc where (dc.job_id=j.id or dc.candidate_job_id=j.id) and dc.review_status='pending') duplicate_pending,
 (j.canonical_job_id is not null and (canonical.source_status<>'active' or cc.status<>'active' or canonical.admin_blocked)) canonical_unavailable
 from public.jobs j join public.companies c on c.id=j.company_id left join public.company_boards b on b.id=j.board_id left join public.job_roles r on r.id=j.normalized_role_id join public.job_categories cat on cat.id=j.job_category_id
 left join public.jobs canonical on canonical.id=j.canonical_job_id left join public.companies cc on cc.id=canonical.company_id
 left join public.job_effective_values pe on pe.job_id=j.id
 left join lateral(select jsonb_agg(jsonb_build_object('original_location',original_location,'city',city,'state_or_region',state_or_region,'country',country,'country_code',country_code,'location_type',location_type,'normalization_status',normalization_status) order by normalized_location_key) items from public.job_locations where job_id=j.id) l on true
 left join lateral(select jsonb_agg(normalized_name order by normalized_name) filter(where kind='department') departments from public.job_departments where job_id=j.id) d on true
 left join lateral(select jsonb_agg(jsonb_build_object('min',minimum_amount,'max',maximum_amount,'currency',currency,'period',period,'location',location_reference) order by id) items from public.job_salary_ranges where job_id=j.id) s on true
 left join lateral(select jsonb_agg(to_jsonb(ov) order by field_name) items from public.job_overrides ov where job_id=j.id and is_active) o on true where j.id=any($1::uuid[])`,
      [ids],
    )
  ).rows;
}
export function normalizedSource(row: JobRow): EffectiveData {
  const data: Record<string, unknown> = {};
  for (const key of overrideFields) data[key] = row[key] ?? null;
  return {
    ...data,
    description_text: row.description_text ?? null,
    source_job_url: row.source_job_url ?? null,
    role_family: row.role_family ?? null,
    normalized_role: row.normalized_role ?? null,
    job_category: row.job_category ?? null,
  } as EffectiveData;
}
export function resolveEffectiveJob(
  source: EffectiveData,
  overrides: JobOverride[],
): EffectiveData {
  const data = { ...source };
  for (const override of overrides)
    if (override.is_active && overrideFields.includes(override.field_name))
      Object.assign(data, { [override.field_name]: override.override_value });
  const description = sanitizeDescription(data.description_html_sanitized);
  data.description_html_sanitized = description.html;
  data.description_text = description.text;
  return data;
}
export function publicationErrors(row: JobRow, data: EffectiveData) {
  const errors: string[] = [];
  if (
    !data.title_normalized?.trim() ||
    !/[\p{L}\p{N}]/u.test(data.title_normalized)
  )
    errors.push("A usable job title is required.");
  if (!validateUrl(data.apply_url))
    errors.push("A usable official application URL is required.");
  if (!data.description_text?.trim())
    errors.push("A usable job description is required.");
  if (row.normalization_status === "invalid")
    errors.push("The normalized source record is invalid.");
  if (row.source_status === "closed")
    errors.push("Closed jobs cannot be published.");
  if (row.duplicate_suppressed)
    errors.push("This job is suppressed as a confirmed duplicate.");
  if (row.admin_blocked) errors.push("This job is administratively blocked.");
  return errors;
}
export function validateJobForPublication(row: JobRow, data: EffectiveData) {
  return [
    ...publicationErrors(row, data),
    ...(row.company_status !== "active" ? ["The company must be active."] : []),
  ];
}
export async function refreshEffectiveJobs(client: PoolClient, ids: string[]) {
  if (!ids.length) return;
  const affected = (
    await client.query(
      "select id from public.jobs where id=any($1::uuid[]) or canonical_job_id=any($1::uuid[]) order by id",
      [ids],
    )
  ).rows.map((row) => row.id);
  const loaded = await loadJobSources(client, affected);
  // Job Intelligence is the single source of a job's role: its primary mapping
  // replaces the role stored at ingestion. Admin overrides still win below.
  const primary = new Map<string, string>(
    (
      await client.query(
        "select job_id,role_id from public.job_role_mappings where is_primary and job_id=any($1::uuid[])",
        [affected],
      )
    ).rows.map((r) => [r.job_id, r.role_id]),
  );
  // With no Job Intelligence role, the AI role check's answer counts as the
  // job's role (29 Dec 2026), so a job it classified can auto-publish. A title
  // rule match counts the same way (31 Dec 2026: about 900 jobs a day such as
  // "Software Engineer" waited in review with a rule role and no mapping).
  // Only enabled roles in enabled categories. Admin overrides still win below.
  for (const r of (
    await client.query(
      `select t.job_id,t.role_id from public.job_role_tags t
         join public.job_roles r on r.id=t.role_id join public.job_categories c on c.id=r.category_id
        where t.match_source in ('ai','rule') and r.is_enabled and c.is_enabled and t.job_id=any($1::uuid[])`,
      [affected],
    )
  ).rows)
    if (!primary.has(r.job_id)) primary.set(r.job_id, r.role_id);
  const primaryRoles = new Map<string, string>(
    (
      await client.query(
        "select id,category_id from public.job_roles where id=any($1::text[])",
        [[...new Set(primary.values())]],
      )
    ).rows.map((r) => [r.id, r.category_id]),
  );
  const rows = loaded.map((row) => {
    const roleId = primary.get(row.id);
    const category = roleId ? primaryRoles.get(roleId) : undefined;
    return roleId && category
      ? { ...row, normalized_role_id: roleId, job_category_id: category }
      : row;
  });
  const roleIds = [
    ...new Set(
      rows
        .flatMap((row) => [
          row.normalized_role_id,
          ...row.active_overrides
            .filter((o: JobOverride) => o.field_name === "normalized_role_id")
            .map((o: JobOverride) => o.override_value),
        ])
        .filter(Boolean),
    ),
  ];
  const roles = (
    await client.query(
      "select id,name,category_id,role_family from public.job_roles where id=any($1::text[])",
      [roleIds],
    )
  ).rows;
  const categories = (
    await client.query("select id,name from public.job_categories")
  ).rows;
  const locationChanges: string[] = [];
  const projections: Record<string, unknown>[] = [],
    locations: Record<string, unknown>[] = [],
    conflicts: Record<string, unknown>[] = [],
    issues: Record<string, unknown>[] = [],
    validity: Record<string, unknown>[] = [];
  for (const row of rows) {
    const source = normalizedSource(row),
      overrides = row.active_overrides as JobOverride[],
      data = resolveEffectiveJob(source, overrides);
    const role = roles.find((role) => role.id === data.normalized_role_id);
    data.normalized_role = role?.name ?? null;
    data.role_family = role?.role_family ?? null;
    data.job_category =
      categories.find((category) => category.id === data.job_category_id)
        ?.name ?? null;
    const errors = publicationErrors(row, data);
    if (role && role.category_id !== data.job_category_id)
      errors.push("The effective role and category must agree.");
    let conflictCount = 0;
    for (const override of overrides) {
      const conflict =
        digest(source[override.field_name]) !==
        digest(override.source_value_at_creation);
      if (conflict) conflictCount++;
      if (conflict !== override.needs_review)
        conflicts.push({ id: override.id, needs_review: conflict });
    }
    // Normalization's own role-rule warnings no longer apply once a role is set.
    const warnings: string[] = (row.normalization_warnings ?? []).filter(
      (w: string) => !(data.normalized_role_id && legacyRoleWarning.test(w)),
    );
    const quality = validateNormalizedJob({
      ...row,
      ...data,
      validation_mode: "production",
      normalization_warnings: warnings,
      invalid_fields: row.invalid_fields ?? [],
    } as NormalizedJob);
    const addIssue = (
      key: string,
      severity: string,
      message: string,
      evidence: unknown,
    ) =>
      issues.push({
        job_id: row.id,
        issue_key: key,
        severity,
        message,
        signature: digest(evidence),
      });
    for (const [index, error] of errors.entries())
      addIssue("publication-" + index, "blocking", error, error);
    if (!data.normalized_role_id)
      addIssue(
        "role",
        "warning",
        "No classified role. Review the title and taxonomy.",
        data.title_normalized,
      );
    // Remote, or any location with a known country, is enough (29 Dec 2026).
    if (
      data.workplace_type !== "remote" &&
      !data.locations.some(
        (location) =>
          location.location_type === "remote" || !!location.country_code,
      )
    )
      addIssue(
        "location",
        "warning",
        "Location is missing or ambiguous.",
        data.locations,
      );
    if (warnings.length)
      addIssue("normalization", "warning", warnings.join(" ").slice(0, 2000), [
        warnings,
        source.title_normalized,
      ]);
    if (conflictCount)
      addIssue(
        "override-conflict",
        "warning",
        "The source changed after an administrator correction. Review the old source, latest source and override.",
        overrides.map((o) => [
          o.field_name,
          source[o.field_name],
          o.source_value_at_creation,
        ]),
      );
    if (row.duplicate_pending)
      addIssue(
        "duplicates",
        "warning",
        "Potential duplicates require review.",
        true,
      );
    if (row.canonical_unavailable)
      addIssue(
        "canonical-unavailable",
        "warning",
        "The canonical job is unavailable. Review the group; no replacement was automatically published.",
        row.canonical_job_id,
      );
    projections.push({
      job_id: row.id,
      title_normalized: data.title_normalized,
      normalized_role_id: data.normalized_role_id,
      job_category_id: data.job_category_id,
      seniority_level: data.seniority_level,
      workplace_type: data.workplace_type,
      employment_type: data.employment_type,
      contract_type: "unknown", // no longer collected; the column is required
      remote_eligibility: data.remote_eligibility,
      data_quality_score: quality.data_quality_score,
      normalization_status: quality.normalization_status,
      has_overrides: overrides.length > 0,
      override_conflicts: conflictCount,
      needs_review: false,
      publication_errors: errors,
      data,
    });
    validity.push({ id: row.id, valid: errors.length === 0 });
    if (
      !row.previous_effective_data ||
      digest(row.previous_effective_data.locations) !== digest(data.locations)
    ) {
      locationChanges.push(row.id);
      data.locations.forEach((location, ordinal) =>
        locations.push({ ...location, job_id: row.id, ordinal }),
      );
    }
  }
  if (conflicts.length)
    await client.query(
      "update public.job_overrides o set needs_review=x.needs_review from jsonb_to_recordset($1) x(id uuid,needs_review boolean) where o.id=x.id",
      [JSON.stringify(conflicts)],
    );
  const cols = [
    "job_id",
    "title_normalized",
    "normalized_role_id",
    "job_category_id",
    "seniority_level",
    "workplace_type",
    "employment_type",
    "contract_type",
    "remote_eligibility",
    "data_quality_score",
    "normalization_status",
    "has_overrides",
    "override_conflicts",
    "needs_review",
    "publication_errors",
    "data",
  ];
  await client.query(
    `insert into public.job_effective_values(${cols.join(",")}) select ${cols.join(",")} from jsonb_populate_recordset(null::public.job_effective_values,$1::jsonb) on conflict(job_id) do update set ${cols
      .filter((key) => key !== "job_id" && key !== "needs_review")
      .map((key) => key + "=excluded." + key)
      .join(
        ",",
      )},updated_at=clock_timestamp() where (to_jsonb(job_effective_values)-'updated_at'-'search_document'-'needs_review') is distinct from (to_jsonb(excluded)-'updated_at'-'search_document'-'needs_review')`,
    [JSON.stringify(projections)],
  );
  await client.query(
    "delete from public.job_effective_locations where job_id=any($1::uuid[])",
    [locationChanges],
  );
  if (locations.length) {
    const cols = [
      "job_id",
      "ordinal",
      "original_location",
      "city",
      "state_or_region",
      "country",
      "country_code",
      "location_type",
      "normalization_status",
    ];
    await client.query(
      `insert into public.job_effective_locations(${cols}) select ${cols} from jsonb_populate_recordset(null::public.job_effective_locations,$1::jsonb)`,
      [JSON.stringify(locations)],
    );
  }
  await client.query(
    "update public.job_review_issues i set status='resolved',updated_at=clock_timestamp() where job_id=any($1::uuid[]) and status='open' and not exists(select 1 from jsonb_to_recordset($2) x(job_id uuid,issue_key text) where x.job_id=i.job_id and x.issue_key=i.issue_key)",
    [affected, JSON.stringify(issues)],
  );
  if (issues.length)
    await client.query(
      `insert into public.job_review_issues(job_id,issue_key,severity,message,signature) select job_id,issue_key,severity,message,signature from jsonb_populate_recordset(null::public.job_review_issues,$1::jsonb) on conflict(job_id,issue_key) do update set severity=excluded.severity,message=excluded.message,signature=excluded.signature,status=case when job_review_issues.signature is distinct from excluded.signature or (job_review_issues.status='resolved' and job_review_issues.reason is null) then 'open' else job_review_issues.status end,reason=case when job_review_issues.signature is distinct from excluded.signature then null else job_review_issues.reason end,updated_at=clock_timestamp() where job_review_issues.signature is distinct from excluded.signature or job_review_issues.message is distinct from excluded.message or job_review_issues.severity is distinct from excluded.severity or (job_review_issues.status='resolved' and job_review_issues.reason is null)`,
      [JSON.stringify(issues)],
    );
  await client.query(
    "update public.job_effective_values e set needs_review=exists(select 1 from public.job_review_issues i where i.job_id=e.job_id and status='open') where job_id=any($1::uuid[]) and e.needs_review is distinct from exists(select 1 from public.job_review_issues i where i.job_id=e.job_id and status='open')",
    [affected],
  );
  await client.query(
    "update public.jobs j set effective_publication_valid=x.valid from jsonb_to_recordset($1) x(id uuid,valid boolean) where j.id=x.id and j.effective_publication_valid is distinct from x.valid",
    [JSON.stringify(validity)],
  );
}
