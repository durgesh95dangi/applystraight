import type { Pool } from "pg";
import { shortCache } from "../short-cache.ts";
import { atsProviderIds } from "../../src/shared/ats.ts";
import type {
  ManagedJob,
  ManagedJobsList,
  JobCounts,
  JobDetail,
} from "../../src/shared/job-management.ts";
import { createJobQueries, uuid } from "./queries.ts";
import { createRunRepository } from "./runs.ts";
import {
  loadJobSources,
  normalizedSource,
  customerEligibility,
} from "./effective.ts";
import { fail } from "./management-validation.ts";
import {
  parsePeriod,
  periodStart,
  type Period,
} from "../../src/shared/period.ts";

/** Which time a job counts at for the period filter (as on Insights). */
export type PeriodBasis = "found" | "posted";
export type PeriodScope = {
  period: Period;
  basis: PeriodBasis;
  start: Date | null;
};
const periodColumn: Record<PeriodBasis, string> = {
  found: "j.first_seen_at",
  posted: "j.source_published_at",
};
/** Reads ?period= and ?period_basis= (defaults: all time, found by us). */
export function readPeriod(params: URLSearchParams): PeriodScope {
  const period = parsePeriod(params.get("period"));
  if (!period)
    fail(
      "Choose today, this week, this month, this year or all time.",
      "INVALID_QUERY",
    );
  const basis = (params.get("period_basis") || "found") as PeriodBasis;
  if (!Object.hasOwn(periodColumn, basis))
    fail("Choose found or posted.", "INVALID_QUERY");
  return { period: period!, basis, start: periodStart(period!) };
}
/**
 * SQL condition for "in the period" (empty for all time). On the posted
 * basis a job without a posted date is left out.
 */
export function periodCondition(
  scope: PeriodScope | undefined,
  bind: (value: unknown) => string,
) {
  if (!scope?.start) return "";
  const column = periodColumn[scope.basis];
  return `${column}>=${bind(scope.start)}::timestamptz and ${column}<=now()`;
}
const joins =
  "from public.jobs j join public.companies c on c.id=j.company_id join public.job_effective_values e on e.job_id=j.id left join public.company_boards b on b.id=j.board_id left join public.job_roles r on r.id=e.normalized_role_id join public.job_categories cat on cat.id=e.job_category_id";
// Only actionable jobs count as needing review (29 Dec 2026): jobs of an
// inactive company can't be published, so they stay out of the review queue
// and its counts. Their data and flags are unchanged.
const needsReview =
  "(c.status='active' and e.needs_review or c.status='active' and (j.canonical_job_id is not null and exists(select 1 from public.jobs root join public.companies rc on rc.id=root.company_id where root.id=j.canonical_job_id and (root.source_status<>'active' or rc.status<>'active' or root.admin_blocked))))";
const selection = `j.normalization_version,j.id,j.company_id,c.name company_name,c.logo_url company_logo_url,c.status company_status,j.board_id,b.board_name,j.source_provider,j.external_job_id,j.requisition_id,j.title_original,e.title_normalized,e.normalized_role_id,r.name normalized_role,e.job_category_id,cat.name job_category,e.data->>'role_family' role_family,e.seniority_level,e.workplace_type,e.employment_type,j.source_status,j.visibility_status,j.first_seen_at,j.last_seen_at,j.source_updated_at,j.source_published_at,j.published_at,j.admin_version version,e.data->'locations' locations,e.data_quality_score,e.normalization_status,${needsReview} needs_review,e.has_overrides,e.override_conflicts,j.duplicate_suppressed,j.canonical_job_id,j.admin_blocked,(${customerEligibility}) is_customer_eligible,e.publication_errors,coalesce((select jsonb_agg(jsonb_build_object('issue_key',i.issue_key,'severity',i.severity,'message',i.message,'status',i.status) order by i.severity,i.issue_key) from public.job_review_issues i where i.job_id=j.id and i.status='open'),'[]'::jsonb) review_issues`;
function dto(row: Record<string, any>) {
  const result = { ...row };
  for (const [key, value] of Object.entries(result))
    if (value instanceof Date) result[key] = value.toISOString();
  return result as ManagedJob;
}
const sorts: Record<string, string> = {
  discovered: "j.first_seen_at desc",
  oldest: "j.first_seen_at asc",
  source_published: "j.source_published_at desc nulls last",
  source_updated: "j.source_updated_at desc nulls last",
  last_seen: "j.last_seen_at desc",
  title: "lower(e.title_normalized)",
  company: "lower(c.name)",
  quality: "e.data_quality_score desc",
};
export function createManagementQueries(pool: Pool) {
  const history = createJobQueries(pool).history;
  async function activity(id?: string, page = 1) {
    if (id && !uuid(id)) fail("Invalid job ID.");
    if (!Number.isInteger(page) || page < 1 || page > 100000)
      fail("Choose a valid activity page.");
    const rows = await pool.query(
      `select a.id,a.job_id,a.actor_id,coalesce(u.name,'System worker') actor_name,a.actor_type,a.action,a.changed_fields,a.previous_values,a.new_values,a.reason,a.created_at from public.job_activity_logs a left join directapply_auth."user" u on u.id=a.actor_id ${id ? "where a.job_id=$1" : ""} order by a.created_at desc,a.id desc limit 50 offset $${id ? 2 : 1}`,
      id ? [id, (page - 1) * 50] : [(page - 1) * 50],
    );
    return rows.rows.map((row) => ({
      ...row,
      created_at: row.created_at.toISOString(),
    }));
  }
  async function overrides(id: string, page = 1) {
    if (!uuid(id) || !Number.isInteger(page) || page < 1 || page > 100000)
      fail("Choose a valid correction history page.");
    return (
      await pool.query(
        "select * from public.job_overrides where job_id=$1 order by created_at desc,id desc limit 50 offset $2",
        [id, (page - 1) * 50],
      )
    ).rows;
  }
  // The dashboard counts read every job; keep them for a minute (30 Dec 2026).
  function statistics(company?: string, scope?: PeriodScope) {
    const minute = scope?.start ? Math.floor(scope.start.getTime() / 60000) : 0;
    return shortCache(
      `jobs.stats:${company ?? ""}:${scope?.period ?? "all"}:${scope?.basis ?? "found"}:${minute}`,
      60_000,
      () => countStatistics(company, scope),
    );
  }
  async function countStatistics(
    company?: string,
    scope?: PeriodScope,
  ): Promise<JobCounts> {
    const values: unknown[] = company ? [company] : [];
    const inPeriod = periodCondition(scope, (value) => {
      values.push(value);
      return "$" + values.length;
    });
    const conditions = [company ? "j.company_id=$1" : "", inPeriod].filter(
      Boolean,
    );
    const filter = conditions.length ? "where " + conditions.join(" and ") : "";
    const row = (
      await pool.query(
        `select count(*)::int total,count(*) filter(where j.source_status='active')::int active,count(*) filter(where j.visibility_status='draft')::int draft,count(*) filter(where j.visibility_status='published')::int published,count(*) filter(where j.visibility_status='hidden')::int hidden,count(*) filter(where j.source_status='closed')::int closed,count(*) filter(where ${needsReview})::int needs_review,count(*) filter(where j.source_provider='manual')::int manual,count(*) filter(where ${customerEligibility})::int customer_eligible,count(*) filter(where j.first_seen_at>=date_trunc('day',now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')::int discovered_today,count(*) filter(where j.first_seen_at>=now()-interval '24 hours' and j.first_seen_at<=now())::int discovered_24h ${joins} ${filter}`,
        values,
      )
    ).rows[0];
    const candidates = (
      await pool.query(
        `select count(*)::int n from public.job_duplicate_candidates d join public.jobs j on j.id=d.job_id where d.review_status='pending' ${company ? "and j.company_id=$1" : ""} ${scope?.start ? `and d.detected_at>=$${values.length}::timestamptz` : ""}`,
        values,
      )
    ).rows[0].n;
    // On the posted basis, jobs found in the period without a posted date are left out.
    const missingPosted =
      scope?.start && scope.basis === "posted"
        ? (
            await pool.query(
              `select count(*)::int n from public.jobs j where j.source_published_at is null and j.first_seen_at>=$1::timestamptz ${company ? "and j.company_id=$2" : ""}`,
              company ? [scope.start, company] : [scope.start],
            )
          ).rows[0].n
        : 0;
    const recent = (
      await pool.query(
        `select j.id,e.title_normalized title,j.published_at ${joins} where j.visibility_status='published' ${company ? "and j.company_id=$1" : ""} ${scope?.start ? `and j.published_at>=$${company ? 2 : 1}::timestamptz` : ""} order by j.published_at desc,j.id desc limit 5`,
        [...(company ? [company] : []), ...(scope?.start ? [scope.start] : [])],
      )
    ).rows.map((row) => ({
      ...row,
      published_at: row.published_at?.toISOString() ?? null,
    }));
    return {
      ...row,
      potential_duplicates: candidates,
      today_timezone: "Asia/Kolkata",
      period: {
        key: scope?.period ?? "all",
        basis: scope?.basis ?? "found",
        start: scope?.start?.toISOString() ?? null,
        missing_posted_date: missingPosted,
      },
      recent_ingestions: (
        await history(
          new URLSearchParams(
            company
              ? { company_id: company, page_size: "10" }
              : { page_size: "10" },
          ),
        )
      ).items,
      recently_published: recent,
      // With a period, only job activity inside it.
      recent_activity: (await activity()).filter(
        (event: { created_at: string | Date }) =>
          !scope?.start || new Date(event.created_at) >= scope.start,
      ),
    } as JobCounts;
  }
  async function list(params: URLSearchParams): Promise<ManagedJobsList> {
    const allowed = [
      "q",
      "company_id",
      "board_id",
      "provider",
      "category",
      "role",
      "seniority",
      "department",
      "country",
      "region",
      "city",
      "remote_eligibility",
      "employment_type",
      "workplace_type",
      "source_status",
      "visibility_status",
      "normalization_status",
      "quality",
      "duplicate_status",
      "has_overrides",
      "missing",
      "sort",
      "page",
      "page_size",
      "view",
      "discovered_within",
      "period",
      "period_basis",
    ];
    const dates = {
      source_published: "j.source_published_at",
      discovered: "j.first_seen_at",
      last_seen: "j.last_seen_at",
      source_updated: "j.source_updated_at",
      published: "j.published_at",
    };
    for (const key of Object.keys(dates))
      allowed.push(key + "_from", key + "_to");
    if (
      [...params.keys()].some(
        (key) => !allowed.includes(key) || params.getAll(key).length !== 1,
      )
    )
      fail("Unsupported or repeated job filters.", "INVALID_QUERY");
    const page = Number(params.get("page") || 1),
      size = Number(params.get("page_size") || 25),
      sort = params.get("sort") || "discovered";
    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 100000 ||
      ![10, 25, 50, 100].includes(size) ||
      !Object.hasOwn(sorts, sort)
    )
      fail("Choose valid pagination and sorting.", "INVALID_QUERY");
    const values: unknown[] = [],
      where: string[] = [],
      bind = (value: unknown) => {
        values.push(value);
        return "$" + values.length;
      };
    const company = params.get("company_id");
    if (company) {
      if (!uuid(company)) fail("Invalid company ID.");
      where.push("j.company_id=" + bind(company));
    }
    const board = params.get("board_id");
    if (board) {
      if (!uuid(board)) fail("Invalid board ID.");
      where.push("j.board_id=" + bind(board));
    }
    for (const [key, column, choices] of [
      ["provider", "j.source_provider", [...atsProviderIds, "manual"]],
      ["source_status", "j.source_status", ["active", "closed", "unknown"]],
      [
        "visibility_status",
        "j.visibility_status",
        ["draft", "published", "hidden"],
      ],
      [
        "normalization_status",
        "e.normalization_status",
        ["normalized", "needs_review", "invalid"],
      ],
      [
        "workplace_type",
        "e.workplace_type",
        ["remote", "hybrid", "onsite", "unknown"],
      ],
      [
        "employment_type",
        "e.employment_type",
        [
          "full_time",
          "part_time",
          "contract",
          "temporary",
          "internship",
          "apprenticeship",
          "freelance",
          "volunteer",
          "unknown",
        ],
      ],
      [
        "remote_eligibility",
        "e.remote_eligibility",
        [
          "worldwide",
          "country_restricted",
          "region_restricted",
          "location_restricted",
          "unknown",
        ],
      ],
      [
        "seniority",
        "e.seniority_level",
        [
          "internship",
          "entry",
          "junior",
          "mid",
          "senior",
          "lead",
          "staff",
          "principal",
          "manager",
          "director",
          "executive",
          "unknown",
        ],
      ],
    ] as [string, string, string[]][]) {
      const value = params.get(key);
      if (value) {
        if (!choices.includes(value))
          fail("Choose valid " + key + ".", "INVALID_QUERY");
        where.push(column + "=" + bind(value));
      }
    }
    for (const [key, column] of [
      ["category", "e.job_category_id"],
      ["role", "e.normalized_role_id"],
    ]) {
      const value = params.get(key);
      if (value) {
        if (value.length > 100 || /\u0000/.test(value))
          fail("Invalid classification filter.");
        where.push(column + "=" + bind(value));
      }
    }
    const department = params.get("department");
    if (department) {
      if (department.length > 200) fail("Department filter is too long.");
      where.push(
        "e.data @> " +
          bind(JSON.stringify({ departments_normalized: [department] })) +
          "::jsonb",
      );
    }
    const location: string[] = [];
    for (const [key, column] of [
      ["country", "country_code"],
      ["region", "state_or_region"],
      ["city", "city"],
    ]) {
      const value = params.get(key);
      if (value) {
        if (value.length > 150 || /\u0000/.test(value))
          fail("Invalid geography filter.");
        location.push(`lower(l.${column})=lower(${bind(value)})`);
      }
    }
    if (location.length)
      where.push(
        `exists(select 1 from public.job_effective_locations l where l.job_id=j.id and ${location.join(" and ")})`,
      );
    const overridden = params.get("has_overrides");
    if (overridden) {
      if (!["true", "false"].includes(overridden))
        fail("Choose a valid overrides filter.");
      where.push("e.has_overrides=" + bind(overridden === "true"));
    }
    const quality = params.get("quality");
    if (quality) {
      const expressions: Record<string, string> = {
        needs_review: needsReview,
        blocking: "cardinality(e.publication_errors)>0",
        low: "e.data_quality_score<60",
        clear: `not ${needsReview}`,
      };
      if (!Object.hasOwn(expressions, quality))
        fail("Choose a valid quality filter.");
      where.push(expressions[quality]);
    }
    const duplicate = params.get("duplicate_status");
    if (duplicate) {
      if (duplicate === "suppressed") where.push("j.duplicate_suppressed");
      else if (["pending", "confirmed", "dismissed"].includes(duplicate))
        where.push(
          `exists(select 1 from public.job_duplicate_candidates d where (d.job_id=j.id or d.candidate_job_id=j.id) and d.review_status=${bind(duplicate)})`,
        );
      else fail("Choose a valid duplicate status.");
    }
    const missing = params.get("missing");
    if (missing) {
      const expressions: Record<string, string> = {
        role: "e.normalized_role_id is null",
        // Same rule as auto-publish: no recognised place and not remote.
        location:
          "not (e.workplace_type='remote' or exists(select 1 from jsonb_array_elements(coalesce(e.data->'locations','[]'::jsonb)) l where l->>'location_type'='remote' or coalesce(l->>'country_code','')<>''))",
        application_url: "nullif(e.data->>'apply_url','') is null",
        description: "nullif(e.data->>'description_text','') is null",
        salary: "jsonb_array_length(e.data->'salary_ranges')=0",
        publication_date: "j.source_published_at is null",
      };
      if (!Object.hasOwn(expressions, missing))
        fail("Choose a supported missing field.");
      where.push(expressions[missing]);
    }
    // Rolling window, matching the "Jobs · 24h" counts (calendar-date filters can't express it).
    const within = params.get("discovered_within");
    if (within) {
      if (within !== "24h") fail("Choose a valid discovery window.");
      where.push(
        "j.first_seen_at>=now()-interval '24 hours' and j.first_seen_at<=now()",
      );
    }
    // Today / this week / this month / this year, India time (src/shared/period.ts).
    const scope = readPeriod(params);
    const inPeriod = periodCondition(scope, bind);
    if (inPeriod) where.push(inPeriod);
    const view = params.get("view");
    if (view) {
      const views: Record<string, string> = {
        all: "true",
        published: "j.visibility_status='published'",
        drafts: "j.visibility_status='draft'",
        hidden: "j.visibility_status='hidden'",
        closed: "j.source_status='closed'",
        review: needsReview,
        manual: "j.source_provider='manual'",
        eligible: customerEligibility,
      };
      if (!Object.hasOwn(views, view)) fail("Choose a valid view.");
      where.push(views[view]);
    }
    for (const [key, column] of Object.entries(dates))
      for (const suffix of ["from", "to"]) {
        const value = params.get(key + "_" + suffix);
        if (value) {
          if (
            !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
            !Number.isFinite(Date.parse(value)) ||
            Number(value.slice(0, 4)) < 1 ||
            new Date(value).toISOString().slice(0, 10) !== value
          )
            fail("Enter valid calendar dates.");
          where.push(
            column +
              (suffix === "from" ? ">=" : "<") +
              bind(value) +
              `::date${suffix === "to" ? "+interval '1 day'" : ""}`,
          );
        }
      }
    const q = (params.get("q") || "").trim();
    if (q) {
      if (q.length > 200 || /\u0000/.test(q)) fail("Search is too long.");
      const term = bind(q),
        pattern = bind("%" + q.replace(/[\\%_]/g, "\\$&") + "%");
      where.push(
        `(e.search_document @@ plainto_tsquery('simple',${term}) or j.search_document @@ plainto_tsquery('simple',${term}) or j.id::text=${term} or c.name ilike ${pattern} or r.name ilike ${pattern} or j.external_job_id ilike ${pattern} or j.requisition_id ilike ${pattern} or exists(select 1 from public.job_effective_locations l where l.job_id=j.id and (l.city ilike ${pattern} or l.country ilike ${pattern} or l.original_location ilike ${pattern})))`,
      );
    }
    const filter = where.length ? "where " + where.join(" and ") : "",
      total = (
        await pool.query(`select count(*)::int n ${joins} ${filter}`, values)
      ).rows[0].n;
    const rows = (
        await pool.query(
          `select ${selection} ${joins} ${filter} order by ${sorts[sort]},j.id desc limit $${values.length + 1} offset $${values.length + 2}`,
          [...values, size, (page - 1) * size],
        )
      ).rows.map(dto),
      summary = await statistics(company ?? undefined, scope);
    return {
      items: rows,
      total,
      page,
      pages: Math.max(1, Math.ceil(total / size)),
      page_size: size,
      summary,
      last_ingestion: summary.recent_ingestions[0] ?? null,
    };
  }
  async function detail(id: string): Promise<JobDetail> {
    if (!uuid(id)) fail("Invalid job ID.");
    const base = (await loadJobSources(pool, [id]))[0];
    if (!base) fail("Job not found.", "NOT_FOUND", 404);
    const projected = (
      await pool.query(
        `select ${selection},e.data effective ${joins} where j.id=$1`,
        [id],
      )
    ).rows[0];
    const overrides = (
      await pool.query(
        "select * from public.job_overrides where job_id=$1 order by is_active desc,created_at desc limit 100",
        [id],
      )
    ).rows;
    const issues = (
      await pool.query(
        "select * from public.job_review_issues where job_id=$1 order by severity,created_at",
        [id],
      )
    ).rows;
    const stored =
      (
        await pool.query(
          "select accepted_input from directapply_auth.job_source_payloads where job_id=$1",
          [id],
        )
      ).rows[0]?.accepted_input ?? null;
    const total = (
      await pool.query(
        "select count(*)::int n from public.job_activity_logs where job_id=$1",
        [id],
      )
    ).rows[0].n;
    return {
      job: {
        ...dto(projected),
        internal_notes: base.internal_notes,
        manual_source_reference: base.manual_source_reference,
        last_admin_modified_at:
          base.last_admin_modified_at?.toISOString() ?? null,
        closed_at: base.closed_at?.toISOString() ?? null,
        published_at: base.published_at?.toISOString() ?? null,
        hidden_at: base.hidden_at?.toISOString() ?? null,
        source_content_hash: base.source_content_hash,
        normalized_content_hash: base.normalized_content_hash,
        normalization_version: base.normalization_version,
        normalization_warnings: base.normalization_warnings,
        field_provenance: base.field_provenance,
        matched_rule_ids: base.matched_rule_ids,
        missing_fields: base.missing_fields,
        invalid_fields: base.invalid_fields,
      },
      source: normalizedSource(base),
      effective: projected.effective,
      overrides,
      issues,
      activity: await activity(id),
      activity_total: total,
      last_ingestion: base.last_ingestion_run_id
        ? await createRunRepository(pool).get(base.last_ingestion_run_id)
        : null,
      manual_input: base.source_provider === "manual" ? stored : null,
      original: {
        title: stored?.title ?? base.title_original,
        location: stored?.location_raw ?? base.location_raw,
        departments: stored?.source_departments ?? null,
        employment_information:
          stored?.employment_type_raw ?? base.employment_type_original,
        source_published_at: base.source_published_at?.toISOString() ?? null,
        source_updated_at: base.source_updated_at?.toISOString() ?? null,
      },
    };
  }
  async function duplicates(params: URLSearchParams) {
    const allowed = [
      "status",
      "company_id",
      "provider",
      "min_score",
      "page",
      "page_size",
      "job_id",
    ];
    if (
      [...params.keys()].some(
        (key) => !allowed.includes(key) || params.getAll(key).length !== 1,
      )
    )
      fail("Invalid duplicate filters.");
    const values: unknown[] = [],
      where: string[] = [],
      bind = (v: unknown) => {
        values.push(v);
        return "$" + values.length;
      };
    for (const key of ["company_id", "job_id"]) {
      const v = params.get(key);
      if (v) {
        if (!uuid(v)) fail("Invalid duplicate relationship ID.");
        where.push(
          key === "company_id"
            ? "j.company_id=" + bind(v)
            : `(d.job_id=${bind(v)} or d.candidate_job_id=$${values.length})`,
        );
      }
    }
    const status = params.get("status") ?? "pending";
    if (status) {
      if (!["pending", "confirmed", "dismissed"].includes(status))
        fail("Invalid review status.");
      where.push("d.review_status=" + bind(status));
    }
    const provider = params.get("provider");
    if (provider) {
      if (
        ![...atsProviderIds, "manual"].includes(
          provider as (typeof atsProviderIds)[number] | "manual",
        )
      )
        fail("Invalid provider.");
      const p = bind(provider);
      where.push(`(j.source_provider=${p} or k.source_provider=${p})`);
    }
    const score = Number(params.get("min_score") || 0),
      page = Number(params.get("page") || 1),
      size = Number(params.get("page_size") || 25);
    if (
      !Number.isInteger(score) ||
      score < 0 ||
      score > 100 ||
      !Number.isInteger(page) ||
      page < 1 ||
      page > 100000 ||
      ![10, 25, 50, 100].includes(size)
    )
      fail("Invalid duplicate pagination/score.");
    where.push("d.match_score>=" + bind(score));
    const from = `from public.job_duplicate_candidates d join public.jobs j on j.id=d.job_id join public.jobs k on k.id=d.candidate_job_id join public.companies c on c.id=j.company_id join public.job_effective_values e on e.job_id=j.id join public.job_effective_values f on f.job_id=k.id where ${where.join(" and ")}`;
    const total = (await pool.query("select count(*)::int n " + from, values))
      .rows[0].n;
    const items = (
      await pool.query(
        `select d.*,j.company_id,c.name company_name,e.title_normalized job_title,f.title_normalized candidate_title,j.source_provider,k.source_provider candidate_provider,j.board_id,k.board_id candidate_board_id,j.apply_url,k.apply_url candidate_apply_url,j.requisition_id,k.requisition_id candidate_requisition_id ${from} order by d.detected_at desc,d.id desc limit $${values.length + 1} offset $${values.length + 2}`,
        [...values, size, (page - 1) * size],
      )
    ).rows;
    return { items, total, page, pages: Math.max(1, Math.ceil(total / size)) };
  }
  return { list, statistics, detail, duplicates, activity, overrides };
}
