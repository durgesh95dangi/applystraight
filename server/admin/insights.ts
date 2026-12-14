import type { Pool } from "pg";

/*
 * Admin hiring insights: how many jobs we found over time, which roles and
 * companies have the most jobs, and the trend for one role or one company.
 *
 * A job counts on the day we first found it (jobs.first_seen_at), the same rule
 * as Companies and Jobs by role. Roles come from job_role_tags, the role
 * customers see. Buckets are UTC weeks (Monday start), months or years.
 *
 * Periods:
 *   week  → chart: last 12 weeks by week;  rankings: last 7 days vs the 7 before
 *   month → chart: last 12 months by month; rankings: last 30 days vs the 30 before
 *   year  → chart: last 5 years by year;    rankings: last 365 days vs the 365 before
 */

export type InsightPeriod = "week" | "month" | "year";
const periods: Record<
  InsightPeriod,
  { unit: "week" | "month" | "year"; buckets: number; days: number }
> = {
  week: { unit: "week", buckets: 12, days: 7 },
  month: { unit: "month", buckets: 12, days: 30 },
  year: { unit: "year", buckets: 5, days: 365 },
};
const roleId = /^[\w.:-]{1,160}$/;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function bad(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

// Fill every bucket in the chart range, including empty ones.
function seriesSql(unit: string, buckets: number, filter: string) {
  return `with b as (
      select generate_series(
        date_trunc('${unit}', clock_timestamp() at time zone 'UTC') - interval '${buckets - 1} ${unit}',
        date_trunc('${unit}', clock_timestamp() at time zone 'UTC'),
        interval '1 ${unit}') bucket),
    c as (
      select date_trunc('${unit}', j.first_seen_at at time zone 'UTC') bucket, count(*)::int n
        from public.jobs j left join public.job_role_tags t on t.job_id=j.id
       where j.first_seen_at >= (date_trunc('${unit}', clock_timestamp() at time zone 'UTC') - interval '${buckets - 1} ${unit}') at time zone 'UTC'
         and ${filter}
       group by 1)
    select to_char(b.bucket,'YYYY-MM-DD') bucket, coalesce(c.n,0)::int jobs
      from b left join c using (bucket) order by b.bucket`;
}

// Jobs in the last N days and the N days before that.
function windowSql(days: number) {
  return {
    current: `j.first_seen_at >= clock_timestamp() - interval '${days} days'`,
    previous: `j.first_seen_at >= clock_timestamp() - interval '${days * 2} days' and j.first_seen_at < clock_timestamp() - interval '${days} days'`,
  };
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
      route = path.slice(base.length);
    const periodKey = (url.searchParams.get("period") ??
      "week") as InsightPeriod;
    if (!periods[periodKey]) return bad("Choose week, month or year.");
    const { unit, buckets, days } = periods[periodKey];
    const w = windowSql(days);
    const limit = Math.min(
      50,
      Math.max(1, Number(url.searchParams.get("limit")) || 10),
    );

    if (route === "" || route === "/") {
      const [series, totals, roles, companies] = await Promise.all([
        pool.query(seriesSql(unit, buckets, "true")),
        pool.query(
          `select count(*) filter (where ${w.current})::int jobs,
                  count(*) filter (where ${w.previous})::int previous,
                  count(distinct j.company_id) filter (where ${w.current})::int companies,
                  count(distinct t.role_id) filter (where ${w.current})::int roles,
                  count(*) filter (where ${w.current} and t.role_id is null)::int without_role
             from public.jobs j left join public.job_role_tags t on t.job_id=j.id
            where j.first_seen_at >= clock_timestamp() - interval '${days * 2} days'`,
        ),
        pool.query(
          `select r.id, r.name,
                  count(*) filter (where ${w.current})::int jobs,
                  count(*) filter (where ${w.previous})::int previous,
                  count(distinct j.company_id) filter (where ${w.current})::int companies
             from public.job_role_tags t
             join public.jobs j on j.id=t.job_id
             join public.job_roles r on r.id=t.role_id
            where j.first_seen_at >= clock_timestamp() - interval '${days * 2} days'
            group by r.id, r.name
           having count(*) filter (where ${w.current}) > 0
            order by jobs desc, lower(r.name), r.id
            limit $1`,
          [limit],
        ),
        pool.query(
          `select c.id, c.name, c.website_domain,
                  count(*) filter (where ${w.current})::int jobs,
                  count(*) filter (where ${w.previous})::int previous,
                  count(distinct t.role_id) filter (where ${w.current})::int roles
             from public.jobs j
             join public.companies c on c.id=j.company_id
             left join public.job_role_tags t on t.job_id=j.id
            where j.first_seen_at >= clock_timestamp() - interval '${days * 2} days'
            group by c.id, c.name, c.website_domain
           having count(*) filter (where ${w.current}) > 0
            order by jobs desc, lower(c.name), c.id
            limit $1`,
          [limit],
        ),
      ]);
      return Response.json({
        period: periodKey,
        days,
        series: series.rows,
        totals: totals.rows[0],
        top_roles: roles.rows,
        top_companies: companies.rows,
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
      const [series, totals, companies] = await Promise.all([
        pool.query(seriesSql(unit, buckets, "t.role_id=$1"), [id]),
        pool.query(
          `select count(*) filter (where ${w.current})::int jobs,
                  count(*) filter (where ${w.previous})::int previous,
                  count(distinct j.company_id) filter (where ${w.current})::int companies
             from public.job_role_tags t join public.jobs j on j.id=t.job_id
            where t.role_id=$1 and j.first_seen_at >= clock_timestamp() - interval '${days * 2} days'`,
          [id],
        ),
        pool.query(
          `select c.id, c.name, c.website_domain,
                  count(*) filter (where ${w.current})::int jobs,
                  count(*) filter (where ${w.previous})::int previous
             from public.job_role_tags t
             join public.jobs j on j.id=t.job_id
             join public.companies c on c.id=j.company_id
            where t.role_id=$1 and j.first_seen_at >= clock_timestamp() - interval '${days * 2} days'
            group by c.id, c.name, c.website_domain
           having count(*) filter (where ${w.current}) > 0
            order by jobs desc, lower(c.name), c.id
            limit $2`,
          [id, limit],
        ),
      ]);
      return Response.json({
        period: periodKey,
        days,
        role: found.rows[0],
        series: series.rows,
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
      const [series, totals, roles] = await Promise.all([
        pool.query(seriesSql(unit, buckets, "j.company_id=$1"), [id]),
        pool.query(
          `select count(*) filter (where ${w.current})::int jobs,
                  count(*) filter (where ${w.previous})::int previous,
                  count(distinct t.role_id) filter (where ${w.current})::int roles
             from public.jobs j left join public.job_role_tags t on t.job_id=j.id
            where j.company_id=$1 and j.first_seen_at >= clock_timestamp() - interval '${days * 2} days'`,
          [id],
        ),
        pool.query(
          `select r.id, r.name,
                  count(*) filter (where ${w.current})::int jobs,
                  count(*) filter (where ${w.previous})::int previous
             from public.jobs j
             join public.job_role_tags t on t.job_id=j.id
             join public.job_roles r on r.id=t.role_id
            where j.company_id=$1 and j.first_seen_at >= clock_timestamp() - interval '${days * 2} days'
            group by r.id, r.name
           having count(*) filter (where ${w.current}) > 0
            order by jobs desc, lower(r.name), r.id
            limit $2`,
          [id, limit],
        ),
      ]);
      return Response.json({
        period: periodKey,
        days,
        company: found.rows[0],
        series: series.rows,
        totals: totals.rows[0],
        top_roles: roles.rows,
      });
    }

    if (route === "/sparklines") {
      // Jobs per UTC week for the last 8 weeks, for up to 100 roles or companies.
      const kind = url.searchParams.get("kind");
      const ids = [
        ...new Set(
          (url.searchParams.get("ids") ?? "").split(",").filter(Boolean),
        ),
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
              date_trunc('week', clock_timestamp() at time zone 'UTC') - interval '7 week',
              date_trunc('week', clock_timestamp() at time zone 'UTC'),
              interval '1 week') bucket),
          c as (
            select ${key} id, date_trunc('week', j.first_seen_at at time zone 'UTC') bucket, count(*)::int n
              from public.jobs j left join public.job_role_tags t on t.job_id=j.id
             where ${key} = any($1::text[])
               and j.first_seen_at >= (date_trunc('week', clock_timestamp() at time zone 'UTC') - interval '7 week') at time zone 'UTC'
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
        if (row.id === ids[0]) weeks.push(row.bucket);
        (series[row.id] ??= []).push(row.jobs);
      }
      return Response.json({ weeks, series });
    }

    return bad("Unknown insights route.", 404);
  };
}
