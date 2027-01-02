import type { Pool, PoolClient } from "pg";
import { randomUUID } from "node:crypto";
import { createCompanyScheduleRepository } from "../sync/company-schedules.ts";
import { atsProviderIds } from "../../src/shared/ats.ts";
import {
  CompanyError,
  companyFields,
  websiteDomain,
  type Company,
  type CompanyInput,
  type CompanyList,
  type CompanySummary,
  type CompanyDetailsData,
} from "../../src/shared/companies.ts";
import { parsePeriod, periodStart } from "../../src/shared/period.ts";

const columns = `id,name,slug,website_url,website_domain,careers_url,logo_url,description,industry,company_size,headquarters_city,headquarters_country,linkedin_url,status,internal_notes,created_by,created_at,updated_at,version`;
function dto(row: Record<string, unknown>): Company {
  return {
    ...row,
    created_at: (row.created_at as Date).toISOString(),
    updated_at: (row.updated_at as Date).toISOString(),
  } as Company;
}
const summarySQL = `select count(*)::int total, count(*) filter(where status='active')::int active, count(*) filter(where status='inactive')::int inactive, count(*) filter(where careers_url is not null)::int with_careers from public.companies`;
/** Totals, plus companies added since $1 (null: all time). */
const periodSummarySQL = `select count(*)::int total, count(*) filter(where status='active')::int active, count(*) filter(where status='inactive')::int inactive, count(*) filter(where careers_url is not null)::int with_careers, count(*) filter(where $1::timestamptz is null or created_at>=$1::timestamptz)::int added_in_period from public.companies`;
/** ?period= for company pages: today, week, month, year or all (default). */
function readCompanyPeriod(params: URLSearchParams) {
  const period = parsePeriod(params.get("period"));
  if (!period)
    throw new CompanyError(
      400,
      "INVALID_QUERY",
      "Choose today, this week, this month, this year or all time.",
    );
  return { period, start: periodStart(period) };
}
function validId(id: string) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  )
    throw new CompanyError(400, "INVALID_ID", "Invalid company ID.");
}
export function createCompanyRepository(
  pool: Pool,
  scope?: (client: PoolClient) => Promise<void>,
) {
  async function get(id: string): Promise<CompanyDetailsData> {
    validId(id);
    const { rows } = await pool.query(
      `select ${columns}, json_build_object(
        'scraped_jobs', (select count(*) from public.jobs where company_id=$1 and source_provider<>'manual'),
        'discovered_24h', (select count(*) from public.jobs where company_id=$1 and source_provider<>'manual' and first_seen_at>=now()-interval '24 hours' and first_seen_at<=now()),
        'successful_syncs_24h', (select count(*) from public.sync_runs where company_id=$1 and status='completed' and completed_at>=now()-interval '24 hours' and completed_at<=now()),
        'failed_syncs_24h', (select count(*) from public.sync_runs where company_id=$1 and status='failed' and completed_at>=now()-interval '24 hours' and completed_at<=now())
      ) metrics from public.companies where id=$1`,
      [id],
    );
    if (!rows.length)
      throw new CompanyError(404, "NOT_FOUND", "Company not found.");
    return { ...dto(rows[0]), metrics: rows[0].metrics };
  }
  async function write(
    actor: string,
    data: Partial<CompanyInput>,
    id?: string,
    version?: number,
    schedule?: unknown,
  ) {
    const client = await pool.connect();
    try {
      await client.query("begin");
      await scope?.(client);
      await client.query("select set_config('directapply.actor_id',$1,true)", [
        actor,
      ]);
      const keys = companyFields.filter((key) => Object.hasOwn(data, key));
      let result;
      if (id) {
        result = await client.query(
          `update public.companies set ${keys.map((key, i) => `${key}=$${i + 1}`).join(",")} where id=$${keys.length + 1} and version=$${keys.length + 2} returning ${columns}`,
          [...keys.map((key) => data[key]), id, version],
        );
        if (!result.rowCount) {
          const current = await client.query(
            "select id from public.companies where id=$1",
            [id],
          );
          throw new CompanyError(
            current.rowCount ? 409 : 404,
            current.rowCount ? "STALE_VERSION" : "NOT_FOUND",
            current.rowCount
              ? "This company changed since you opened it. Reload before saving."
              : "Company not found.",
          );
        }
      } else {
        const companyId = randomUUID();
        const base =
          (data.name ?? "company")
            .normalize("NFKD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "")
            .slice(0, 80)
            .replace(/-$/, "") || "company";
        result = await client.query(
          `insert into public.companies (${keys.join(",")},id,slug,created_by) values (${[...keys, "id", "slug", "created_by"].map((_, i) => `$${i + 1}`).join(",")}) returning ${columns}`,
          [
            ...keys.map((key) => data[key]),
            companyId,
            `${base}-${companyId}`,
            actor,
          ],
        );
        if (schedule !== undefined) {
          if (
            !schedule ||
            typeof schedule !== "object" ||
            Array.isArray(schedule) ||
            Object.hasOwn(schedule, "version")
          )
            throw new CompanyError(
              400,
              "INVALID_INPUT",
              "Submit valid company schedule settings.",
            );
          await createCompanyScheduleRepository(pool).save(
            companyId,
            actor,
            { ...schedule, version: 1 },
            client,
          );
        }
      }
      await client.query("commit");
      return dto(result.rows[0]);
    } catch (error) {
      await client.query("rollback");
      if (
        (error as { code?: string; constraint?: string }).code === "23505" &&
        (error as { constraint?: string }).constraint ===
          "companies_website_domain_key" &&
        data.website_url
      ) {
        const duplicate = await client.query(
          "select id,name,website_domain from public.companies where website_domain=$1",
          [websiteDomain(data.website_url)],
        );
        const conflict = new CompanyError(
          409,
          "DUPLICATE_COMPANY",
          "A company already uses this website domain. Review the existing record or use the correct separate company domain.",
        );
        conflict.company = duplicate.rows[0];
        throw conflict;
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async function list(params: URLSearchParams): Promise<CompanyList> {
    const allowed = [
      "q",
      "status",
      "industry",
      "country",
      "careers",
      "provider",
      "grade",
      "sort",
      "page",
      "page_size",
      "period",
      "with_jobs",
    ];
    if (
      [...params.keys()].some(
        (key) => !allowed.includes(key) || params.getAll(key).length !== 1,
      )
    )
      throw new CompanyError(
        400,
        "INVALID_QUERY",
        "Unsupported or repeated list parameters.",
      );
    // Period (29 Dec 2026): "Jobs" counts jobs found in the period instead of
    // the last 24 hours, "Most jobs" sorts by it, and with_jobs=yes keeps only
    // companies with jobs in the period.
    const scope = readCompanyPeriod(params);
    const withJobs = params.get("with_jobs") ?? "";
    if (!["", "yes"].includes(withJobs))
      throw new CompanyError(400, "INVALID_QUERY", "Choose valid filters.");
    const q = (params.get("q") ?? "").trim(),
      status = params.get("status") ?? "",
      careers = params.get("careers") ?? "",
      provider = params.get("provider") ?? "",
      grade = params.get("grade") ?? "",
      sort = params.get("sort") || "jobs_total_desc";
    const industry = (params.get("industry") ?? "").trim(),
      country = (params.get("country") ?? "").trim();
    const page = Number(params.get("page") || 1),
      size = Number(params.get("page_size") || 25);
    if (
      q.length > 200 ||
      industry.length > 120 ||
      country.length > 100 ||
      /\u0000/.test(q + industry + country) ||
      !["", "active", "inactive"].includes(status) ||
      !["", "yes", "no"].includes(careers) ||
      !["", "A", "B", "C", "D"].includes(grade) ||
      (provider !== "" &&
        !(atsProviderIds as readonly string[]).includes(provider)) ||
      ![
        "name",
        "name_desc",
        "added",
        "updated",
        "jobs_24h_desc",
        "jobs_24h_asc",
        "jobs_total_desc",
        "jobs_total_asc",
        "score_desc",
      ].includes(sort) ||
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 1000000 ||
      ![10, 25, 50, 100].includes(size)
    )
      throw new CompanyError(
        400,
        "INVALID_QUERY",
        "Choose valid filters, sorting and pagination.",
      );
    const values: unknown[] = [],
      where: string[] = [];
    const bind = (value: unknown) => {
      values.push(value);
      return `$${values.length}`;
    };
    if (q) {
      const term = bind(`%${q.replace(/[\\%_]/g, "\\$&")}%`);
      where.push(
        `(name ilike ${term} or website_domain ilike ${term} or industry ilike ${term})`,
      );
    }
    if (status) where.push(`status=${bind(status)}`);
    if (industry) where.push(`lower(industry)=lower(${bind(industry)})`);
    if (country)
      where.push(`lower(headquarters_country)=lower(${bind(country)})`);
    if (careers)
      where.push(`careers_url is ${careers === "yes" ? "not " : ""}null`);
    if (provider)
      where.push(
        `exists(select 1 from public.company_boards cb where cb.company_id=public.companies.id and cb.provider=${bind(provider)})`,
      );
    if (grade)
      where.push(
        `coalesce((select coalesce(s.grade_override,s.grade) from public.company_sync_schedules s where s.company_id=public.companies.id),'D')=${bind(grade)}`,
      );
    // The start is our own ISO instant (periodStart), never user text.
    const windowStart = scope.start
      ? `'${scope.start.toISOString()}'::timestamptz`
      : "now()-interval '24 hours'";
    const inWindow = (alias: string) =>
      `${alias}first_seen_at>=${windowStart} and ${alias}first_seen_at<=now()`;
    // Only with a period: on all time the switch is hidden and ignored.
    if (withJobs && scope.start)
      where.push(
        `exists(select 1 from public.jobs wj where wj.company_id=public.companies.id and wj.source_provider<>'manual' and ${inWindow("wj.")})`,
      );
    const clause = where.length ? `where ${where.join(" and ")}` : "";
    const order = {
      name: "lower(name) asc,id asc",
      name_desc: "lower(name) desc,id desc",
      added: "created_at desc,id",
      updated: "updated_at desc,id",
      jobs_24h_desc: "jobs_in_current_window desc,lower(name),id",
      jobs_24h_asc: "jobs_in_current_window asc,lower(name),id",
      jobs_total_desc: scope.start
        ? "jobs_in_current_window desc,total_tracked_jobs desc,lower(name),id"
        : "total_tracked_jobs desc,lower(name),id",
      jobs_total_asc: "total_tracked_jobs asc,lower(name),id",
      score_desc: "coalesce(sched.posting_score,0) desc,lower(name),id",
    }[sort]!;
    const client = await pool.connect();
    try {
      await client.query("begin isolation level repeatable read read only");
      const total = Number(
        (
          await client.query(
            `select count(*)::int total from public.companies ${clause}`,
            values,
          )
        ).rows[0].total,
      );
      const pages = Math.max(1, Math.ceil(total / size)),
        effectivePage = Math.min(page, pages);
      const rows = (
        await client.query(
          `with company_job_counts as (
             select company_id,
               count(*) filter(where ${inWindow("")})::int jobs_in_current_window,
               count(*)::int total_tracked_jobs
             from public.jobs where source_provider<>'manual' group by company_id
           )
           select ${columns},coalesce(job_counts.jobs_in_current_window,0)::int jobs_in_current_window,coalesce(job_counts.total_tracked_jobs,0)::int total_tracked_jobs,
             coalesce(sched.posting_score,0)::int posting_score,coalesce(sched.effective_grade,'D') grade,sched.grade_override,sched.boost_until
           from public.companies left join company_job_counts job_counts on job_counts.company_id=public.companies.id
           left join lateral (select s.posting_score,coalesce(s.grade_override,s.grade) effective_grade,s.grade_override,s.boost_until from public.company_sync_schedules s where s.company_id=public.companies.id) sched on true
           ${clause} order by ${order} limit $${values.length + 1} offset $${values.length + 2}`,
          [...values, size, (effectivePage - 1) * size],
        )
      ).rows;
      // All time keeps the old summary; a period adds added_in_period.
      const summary: CompanySummary = scope.start
        ? (await client.query(periodSummarySQL, [scope.start])).rows[0]
        : (await client.query(summarySQL)).rows[0];
      const industries = (
        await client.query(
          "select distinct industry from public.companies where industry is not null order by industry limit 200",
        )
      ).rows.map((row) => row.industry as string);
      const countries = (
        await client.query(
          "select distinct headquarters_country from public.companies where headquarters_country is not null order by headquarters_country limit 250",
        )
      ).rows.map((row) => row.headquarters_country as string);
      await client.query("commit");
      return {
        items: rows.map((row) => ({
          ...dto(row),
          jobs_in_current_window: Number(row.jobs_in_current_window),
          total_tracked_jobs: Number(row.total_tracked_jobs),
          posting_score: Number(row.posting_score),
          grade: row.grade,
          grade_pinned: row.grade_override !== null,
          boosted:
            row.boost_until !== null && new Date(row.boost_until) > new Date(),
        })),
        summary,
        jobs_window: scope.start ? scope.period : "24h",
        total,
        page: effectivePage,
        page_size: size,
        pages,
        industries,
        countries,
      };
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }

  async function dashboard() {
    const summary = (await pool.query(summarySQL)).rows[0] as CompanySummary;
    const recent = (
      await pool.query(
        "select id,name,website_domain,created_at from public.companies order by created_at desc,id limit 5",
      )
    ).rows.map((row) => ({
      ...row,
      created_at: row.created_at.toISOString(),
    }));
    return { summary, recent };
  }
  return { get, write, list, dashboard };
}
