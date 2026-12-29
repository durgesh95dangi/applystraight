import type { Pool } from "pg";

/*
 * Admin hiring insights, in India time (Asia/Kolkata).
 *
 * Views (offset 0 = the current one, 1 = the one before, ...):
 *   day   → one calendar day, 24 hourly points (00:00 to 23:00)
 *   week  → one Monday-to-Sunday week, 7 daily points
 *   month → one calendar month, a point for every day (1 to 28/29/30/31)
 *   year  → one calendar year (1 Jan to 31 Dec), 12 monthly points
 * Hours and days that have not happened yet come back as null, so the line
 * stops at "now" instead of dropping to zero.
 *
 * What counts as the job's time (basis):
 *   found  → jobs.first_seen_at, when our sync first saw the job (exact time,
 *            every job has it). Default.
 *   posted → jobs.source_published_at, the date the company's career page
 *            gives; jobs without one fall back to first_seen_at. Many sources
 *            give a date only (stored as 00:00 UTC = 05:30 India), so hourly
 *            charts on this basis pile up at 05:30. The totals say how many.
 *
 * "previous" compares with the same stretch of the period before: today until
 * now vs yesterday until the same time; a finished period vs the whole period
 * before it.
 *
 * Roles come from job_role_tags (the role customers see).
 */

export type InsightView = "day" | "week" | "month" | "year";
export type InsightBasis = "found" | "posted";
const TZ = "Asia/Kolkata";
const views: Record<
  InsightView,
  { step: "hour" | "day" | "month"; max: number }
> = {
  day: { step: "hour", max: 400 },
  week: { step: "day", max: 104 },
  month: { step: "day", max: 36 },
  year: { step: "month", max: 10 },
};
const timeOf: Record<InsightBasis, string> = {
  found: "j.first_seen_at",
  posted: "coalesce(j.source_published_at, j.first_seen_at)",
};
const roleId = /^[\w.:-]{1,160}$/;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function bad(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

/*
 * One row "r" with the chosen period's bounds. $1 is the offset (integer).
 * start_local/end_local are India wall-clock times; *_at are real instants.
 */
function rangeCte(view: InsightView) {
  return `r as (
    select s start_local, s + interval '1 ${view}' end_local,
           s at time zone '${TZ}' start_at,
           (s + interval '1 ${view}') at time zone '${TZ}' end_at,
           (s - interval '1 ${view}') at time zone '${TZ}' prev_start_at,
           least(s at time zone '${TZ}',
                 ((s - interval '1 ${view}') at time zone '${TZ}') + (clock_timestamp() - (s at time zone '${TZ}'))) prev_end_at
      from (select date_trunc('${view}', clock_timestamp() at time zone '${TZ}') - $1::int * interval '1 ${view}' s) x)`;
}

export function createInsightsService(
  pool: Pool,
  authorize: (request: Request) => Promise<{ id: string }>,
) {
  const base = "/api/admin/insights";
  return async (request: Request, path: string) => {
    await authorize(request);
    if (request.method !== "GET")
      return Response.json(
        { error: "Method not allowed" },
        { status: 405, headers: { Allow: "GET" } },
      );
    const url = new URL(request.url),
      route = path.slice(base.length),
      params = url.searchParams;
    const view = (params.get("view") ?? "day") as InsightView;
    if (!Object.hasOwn(views, view))
      return bad("Choose day, week, month or year.");
    const basis = (params.get("basis") ?? "found") as InsightBasis;
    if (!timeOf[basis]) return bad("Choose found or posted.");
    const offset = Math.trunc(Number(params.get("offset") ?? 0));
    if (!Number.isFinite(offset) || offset < 0 || offset > views[view].max)
      return bad("Choose a period that is not in the future.");
    const limit = Math.min(50, Math.max(1, Number(params.get("limit")) || 10));
    const { step } = views[view];
    const ts = timeOf[basis];
    const r = rangeCte(view);
    const inRange = `${ts} >= r.start_at and ${ts} < r.end_at`;
    const inPrevious = `${ts} >= r.prev_start_at and ${ts} < r.prev_end_at`;
    const window = `${ts} >= r.prev_start_at and ${ts} < r.end_at`;

    // filter uses $2 when it needs a value.
    const series = (filter: string, values: unknown[] = []) =>
      pool.query<{ bucket: string; jobs: number | null }>(
        `with ${r},
           b as (select generate_series(r.start_local, r.end_local - interval '1 ${step}', interval '1 ${step}') bucket from r),
           c as (select date_trunc('${step}', ${ts} at time zone '${TZ}') bucket, count(*)::int n
                   from public.jobs j left join public.job_role_tags t on t.job_id=j.id, r
                  where ${inRange} and ${filter}
                  group by 1)
         select to_char(b.bucket, 'YYYY-MM-DD"T"HH24:MI') bucket,
                case when b.bucket at time zone '${TZ}' > clock_timestamp() then null
                     else coalesce(c.n, 0) end jobs
           from b left join c using (bucket) order by b.bucket`,
        [offset, ...values],
      );
    const period = () =>
      pool.query<{
        start: string;
        end: string;
        is_current: boolean;
        previous_until: string;
      }>(
        `with ${r}
         select to_char(r.start_local, 'YYYY-MM-DD') start,
                to_char(r.end_local - interval '1 day', 'YYYY-MM-DD') "end",
                clock_timestamp() < r.end_at is_current,
                to_char(r.prev_end_at at time zone '${TZ}', 'YYYY-MM-DD"T"HH24:MI') previous_until
           from r`,
        [offset],
      );
    // with_posted_*: how trustworthy "posted" times are in this period.
    const totalsSql = (filter: string, extra: string) =>
      `with ${r}
       select count(*) filter (where ${inRange})::int jobs,
              count(*) filter (where ${inPrevious})::int previous,
              count(*) filter (where ${inRange} and j.source_published_at is not null)::int with_posted_date,
              count(*) filter (where ${inRange} and j.source_published_at is not null
                               and (j.source_published_at at time zone 'UTC')::time <> time '00:00')::int with_posted_time
              ${extra}
         from public.jobs j left join public.job_role_tags t on t.job_id=j.id, r
        where ${window} and ${filter}`;
    const rankRoles = (filter: string, values: unknown[] = []) =>
      pool.query(
        `with ${r}
         select ro.id, ro.name,
                count(*) filter (where ${inRange})::int jobs,
                count(*) filter (where ${inPrevious})::int previous,
                count(distinct j.company_id) filter (where ${inRange})::int companies
           from public.job_role_tags t
           join public.jobs j on j.id=t.job_id
           join public.job_roles ro on ro.id=t.role_id, r
          where ${window} and ${filter}
          group by ro.id, ro.name
         having count(*) filter (where ${inRange}) > 0
          order by jobs desc, lower(ro.name), ro.id
          limit ${limit}`,
        [offset, ...values],
      );
    const rankCompanies = (filter: string, values: unknown[] = []) =>
      pool.query(
        `with ${r}
         select c.id, c.name, c.website_domain,
                count(*) filter (where ${inRange})::int jobs,
                count(*) filter (where ${inPrevious})::int previous,
                count(distinct t.role_id) filter (where ${inRange})::int roles
           from public.jobs j
           join public.companies c on c.id=j.company_id
           left join public.job_role_tags t on t.job_id=j.id, r
          where ${window} and ${filter}
          group by c.id, c.name, c.website_domain
         having count(*) filter (where ${inRange}) > 0
          order by jobs desc, lower(c.name), c.id
          limit ${limit}`,
        [offset, ...values],
      );

    if (route === "" || route === "/") {
      const [range, chart, totals, roles, companies] = await Promise.all([
        period(),
        series("true"),
        pool.query(
          totalsSql(
            "true",
            `, count(distinct j.company_id) filter (where ${inRange})::int companies,
               count(distinct t.role_id) filter (where ${inRange})::int roles,
               count(*) filter (where ${inRange} and t.role_id is null)::int without_role`,
          ),
          [offset],
        ),
        rankRoles("true"),
        rankCompanies("true"),
      ]);
      return Response.json({
        view,
        basis,
        offset,
        timezone: TZ,
        range: range.rows[0],
        series: chart.rows,
        totals: totals.rows[0],
        top_roles: roles.rows,
        top_companies: companies.rows,
      });
    }

    if (route === "/popular-roles") {
      // Top roles today, this week (Mon-Sun) and this month, India time.
      const bounds = `w as (select date_trunc('day', clock_timestamp() at time zone '${TZ}') d,
                           date_trunc('week', clock_timestamp() at time zone '${TZ}') wk,
                           date_trunc('month', clock_timestamp() at time zone '${TZ}') m)`;
      const counts = `count(*) filter (where ${ts} >= w.d at time zone '${TZ}')::int "today",
                count(*) filter (where ${ts} >= w.wk at time zone '${TZ}')::int "week",
                count(*) filter (where ${ts} >= w.m at time zone '${TZ}')::int "month"`;
      const since = `${ts} >= least(w.wk, w.m) at time zone '${TZ}' and ${ts} <= clock_timestamp()`;
      const [roles, totals] = await Promise.all([
        pool.query<{
          id: string;
          name: string;
          today: number;
          week: number;
          month: number;
        }>(
          `with ${bounds}
           select ro.id, ro.name, ${counts}
             from public.job_role_tags t
             join public.jobs j on j.id=t.job_id
             join public.job_roles ro on ro.id=t.role_id, w
            where ${since}
            group by ro.id, ro.name`,
        ),
        pool.query<{ today: number; week: number; month: number }>(
          `with ${bounds} select ${counts} from public.jobs j, w where ${since}`,
        ),
      ]);
      const top = (key: "today" | "week" | "month") =>
        roles.rows
          .filter((row) => row[key] > 0)
          .sort(
            (a, b) =>
              b[key] - a[key] ||
              a.name.localeCompare(b.name) ||
              a.id.localeCompare(b.id),
          )
          .slice(0, limit)
          .map((row) => ({ id: row.id, name: row.name, jobs: row[key] }));
      return Response.json({
        basis,
        timezone: TZ,
        totals: totals.rows[0],
        today: top("today"),
        week: top("week"),
        month: top("month"),
      });
    }

    const role = /^\/roles\/([^/]+)$/.exec(route);
    if (role) {
      const id = decodeURIComponent(role[1]);
      if (!roleId.test(id)) return bad("Unknown role.", 404);
      const found = await pool.query<{ id: string; name: string }>(
        "select id, name from public.job_roles where id=$1",
        [id],
      );
      if (!found.rows[0]) return bad("Unknown role.", 404);
      const [range, chart, totals, companies] = await Promise.all([
        period(),
        series("t.role_id=$2", [id]),
        pool.query(
          totalsSql(
            "t.role_id=$2",
            `, count(distinct j.company_id) filter (where ${inRange})::int companies`,
          ),
          [offset, id],
        ),
        rankCompanies("t.role_id=$2", [id]),
      ]);
      return Response.json({
        view,
        basis,
        offset,
        timezone: TZ,
        role: found.rows[0],
        range: range.rows[0],
        series: chart.rows,
        totals: totals.rows[0],
        top_companies: companies.rows,
      });
    }

    const company = /^\/companies\/([^/]+)$/.exec(route);
    if (company) {
      const id = company[1];
      if (!uuid.test(id)) return bad("Unknown company.", 404);
      const found = await pool.query<{ id: string; name: string }>(
        "select id, name from public.companies where id=$1",
        [id],
      );
      if (!found.rows[0]) return bad("Unknown company.", 404);
      const [range, chart, totals, roles] = await Promise.all([
        period(),
        series("j.company_id=$2", [id]),
        pool.query(
          totalsSql(
            "j.company_id=$2",
            `, count(distinct t.role_id) filter (where ${inRange})::int roles`,
          ),
          [offset, id],
        ),
        rankRoles("j.company_id=$2", [id]),
      ]);
      return Response.json({
        view,
        basis,
        offset,
        timezone: TZ,
        company: found.rows[0],
        range: range.rows[0],
        series: chart.rows,
        totals: totals.rows[0],
        top_roles: roles.rows,
      });
    }

    if (route === "/sparklines") {
      // Jobs found per India-time week (Monday start), last 8 weeks.
      const kind = params.get("kind");
      const ids = [
        ...new Set((params.get("ids") ?? "").split(",").filter(Boolean)),
      ];
      if (kind !== "role" && kind !== "company")
        return bad("Choose role or company.");
      if (
        ids.length > 100 ||
        ids.some((id) => !(kind === "role" ? roleId : uuid).test(id))
      )
        return bad("Choose up to 100 valid identifiers.");
      if (!ids.length) return Response.json({ weeks: [], series: {} });
      const key = kind === "role" ? "t.role_id" : "j.company_id::text";
      const { rows } = await pool.query<{
        id: string;
        bucket: string;
        jobs: number;
      }>(
        `with b as (
            select generate_series(
              date_trunc('week', clock_timestamp() at time zone '${TZ}') - interval '7 week',
              date_trunc('week', clock_timestamp() at time zone '${TZ}'),
              interval '1 week') bucket),
          c as (
            select ${key} id, date_trunc('week', j.first_seen_at at time zone '${TZ}') bucket, count(*)::int n
              from public.jobs j left join public.job_role_tags t on t.job_id=j.id
             where ${key} = any($1::text[])
               and j.first_seen_at >= (date_trunc('week', clock_timestamp() at time zone '${TZ}') - interval '7 week') at time zone '${TZ}'
             group by 1, 2)
          select i.id, to_char(b.bucket,'YYYY-MM-DD') bucket, coalesce(c.n,0)::int jobs
            from unnest($1::text[]) i(id) cross join b
            left join c on c.id=i.id and c.bucket=b.bucket
           order by i.id, b.bucket`,
        [ids],
      );
      const weeks: string[] = [];
      const series: Record<string, number[]> = {};
      for (const row of rows) {
        if (row.id === rows[0].id) weeks.push(row.bucket);
        (series[row.id] ??= []).push(row.jobs);
      }
      return Response.json({ weeks, series });
    }

    return bad("Unknown insights route.", 404);
  };
}
