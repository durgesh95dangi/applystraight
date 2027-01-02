import type { Pool } from "pg";
import { CompanyError, validateCompany } from "../src/shared/companies.ts";
import { readJson } from "./input.ts";
import { createCompanyRepository } from "./companies/repository.ts";
import { createBoardRepository } from "./ats/repository.ts";
import { createJobQueries } from "./jobs/queries.ts";
import { readPeriod } from "./jobs/management-queries.ts";
import { createSyncRepository } from "./sync/repository.ts";
import { autoConnectBoard } from "./ats/auto-board.ts";
import type { AtsFetch } from "./ats/http.ts";
function validId(id: string) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  )
    throw new CompanyError(400, "INVALID_ID", "Invalid company ID.");
}
export function createCompanyServices(
  pool: Pool,
  authorize: (request: Request) => Promise<{ id: string }>,
  fetcher?: AtsFetch,
) {
  const repository = createCompanyRepository(pool);
  // A supported ATS link on the company adds and tests its board on save.
  const connectBoard = (actor: string, company: Record<string, any>) =>
    autoConnectBoard(pool, actor, company as never, fetcher);
  return async function companiesApi(
    request: Request,
    path: string,
  ): Promise<Response> {
    const actor = await authorize(request);
    if (path === "/api/admin/dashboard" && request.method === "GET") {
      const customerMetricsLoad = (async () => {
        const client = await pool.connect();
        try {
          await client.query("begin read only");
          await client.query(
            "select set_config('directapply.actor_id', $1, true)",
            [actor.id],
          );
          const { rows } = await client.query(
            "select directapply_auth.admin_customer_metrics() as customer_metrics",
          );
          await client.query("commit");
          return rows[0]?.customer_metrics ?? null;
        } catch {
          await client.query("rollback").catch(() => {});
          return null;
        } finally {
          client.release();
        }
      })();
      // ?period=today|week|month|year (India time): the cards, sync runs,
      // attention counts and recent activity cover that period (29 Dec 2026).
      const scope = readPeriod(new URL(request.url).searchParams);
      const since = scope.start;
      const inPeriod = (row: { created_at: string | Date }) =>
        !since || new Date(row.created_at) >= since;
      // All parts at once, not one after another (31 Dec 2026: the dashboard
      // numbers took 1 to 2 seconds to show).
      const [
        overview,
        added,
        boards,
        methodPeriod,
        jobs,
        synchronization,
        operations,
        admin_activity,
        extraction_activity,
      ] = await Promise.all([
        repository.dashboard(),
        pool
          .query(
            "select count(*)::int n from public.companies where $1::timestamptz is null or created_at>=$1::timestamptz",
            [since],
          )
          .then((r) => r.rows[0].n as number),
        createBoardRepository(pool).overview(),
        since
          ? pool
              .query(
                "select provider,count(*) filter(where status='completed')::int ok,count(*) filter(where status='failed')::int failed from public.sync_runs where completed_at>=$1::timestamptz group by provider",
                [since],
              )
              .then((r) =>
                Object.fromEntries(
                  r.rows.map((row) => [
                    row.provider,
                    { ok: row.ok, failed: row.failed },
                  ]),
                ),
              )
          : Promise.resolve(null),
        createJobQueries(pool).statistics(undefined, scope),
        createSyncRepository(pool).statistics(since),
        pool
          .query(
            "select (select jsonb_build_object('overall',data->'overall','quality',jsonb_build_object('summary',data->'quality'->'summary')) from public.monitoring_snapshots where id) monitoring,(select sampled_at from public.monitoring_snapshots where id) sampled_at,(select count(*)::int from public.operational_alerts where status<>'resolved' and ($1::timestamptz is null or last_detected_at>=$1::timestamptz)) open_alerts,(select count(*)::int from public.company_import_batches where status in ('validating','pending','running')) active_imports",
            [since],
          )
          .then((r) => r.rows[0]),
        pool
          .query(
            "select id,created_at,action,actor_name from directapply_auth.admin_audit_events where $1::timestamptz is null or created_at>=$1::timestamptz order by created_at desc,id limit 5",
            [since],
          )
          .then((r) => r.rows),
        pool
          .query("select * from directapply_auth.recent_extractions()")
          .then((r) => r.rows.filter(inPeriod)),
      ]);
      const customerMetrics = await customerMetricsLoad;
      return Response.json({
        ...overview,
        summary: { ...overview.summary, added_in_period: added },
        recent: overview.recent.filter(inPeriod),
        period: { key: scope.period, start: since?.toISOString() ?? null },
        boards: { ...boards, period: methodPeriod },
        jobs,
        synchronization,
        operations,
        admin_activity,
        extraction_activity,
        ...(customerMetrics ? { customer_metrics: customerMetrics } : {}),
      });
    }
    if (path === "/api/admin/companies") {
      if (request.method === "GET")
        return Response.json(
          await repository.list(new URL(request.url).searchParams),
        );
      if (request.method === "POST") {
        const raw = await readJson(request);
        const body =
          raw && typeof raw === "object" && !Array.isArray(raw)
            ? (raw as Record<string, unknown>)
            : null;
        const schedule = body?.sync_schedule;
        const input = body
          ? Object.fromEntries(
              Object.entries(body).filter(([key]) => key !== "sync_schedule"),
            )
          : raw;
        const parsed = validateCompany(input);
        if (Object.keys(parsed.fields).length)
          throw new CompanyError(
            400,
            "VALIDATION_FAILED",
            "Check the highlighted company fields.",
            parsed.fields,
          );
        const company = await repository.write(
          actor.id,
          parsed.data,
          undefined,
          undefined,
          schedule,
        );
        const ats_board = await connectBoard(actor.id, company);
        return Response.json(
          { ...company, ats_board },
          {
            status: 201,
            headers: { Location: `/api/admin/companies/${company.id}` },
          },
        );
      }
      return Response.json(
        { error: "Method not allowed" },
        { status: 405, headers: { Allow: "GET, POST" } },
      );
    }
    const match = /^\/api\/admin\/companies\/([^/]+)$/.exec(path);
    if (match) {
      validId(match[1]);
      if (request.method === "GET")
        return Response.json(await repository.get(match[1]));
      if (request.method === "PATCH") {
        const parsed = validateCompany(await readJson(request), true);
        if (Object.keys(parsed.fields).length)
          throw new CompanyError(
            400,
            "VALIDATION_FAILED",
            "Check the highlighted company fields.",
            parsed.fields,
          );
        const company = await repository.write(
          actor.id,
          parsed.data,
          match[1],
          parsed.expectedVersion,
        );
        const urlChanged =
          "careers_url" in parsed.data || "website_url" in parsed.data;
        return Response.json(
          urlChanged
            ? { ...company, ats_board: await connectBoard(actor.id, company) }
            : company,
        );
      }
      return Response.json(
        { error: "Method not allowed" },
        { status: 405, headers: { Allow: "GET, PATCH" } },
      );
    }
    return Response.json({ error: "Unknown admin API route" }, { status: 404 });
  };
}
