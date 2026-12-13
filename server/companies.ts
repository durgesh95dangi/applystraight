import type { Pool } from "pg";
import { CompanyError, validateCompany } from "../src/shared/companies.ts";
import { readJson } from "./input.ts";
import { createCompanyRepository } from "./companies/repository.ts";
import { createBoardRepository } from "./ats/repository.ts";
import { createJobQueries } from "./jobs/queries.ts";
import { createSyncRepository } from "./sync/repository.ts";
function validId(id: string) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  )
    throw new CompanyError(400, "INVALID_ID", "Invalid company ID.");
}
export function createCompanyServices(
  pool: Pool,
  authorize: (request: Request) => Promise<{ id: string }>,
) {
  const repository = createCompanyRepository(pool);
  return async function companiesApi(
    request: Request,
    path: string,
  ): Promise<Response> {
    const actor = await authorize(request);
    if (path === "/api/admin/dashboard" && request.method === "GET") {
      const customerMetrics = await (async () => {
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
      return Response.json({
        ...(await repository.dashboard()),
        boards: await createBoardRepository(pool).overview(),
        jobs: await createJobQueries(pool).statistics(),
        synchronization: await createSyncRepository(pool).statistics(),
        operations: (
          await pool.query(
            "select (select jsonb_build_object('overall',data->'overall','quality',jsonb_build_object('summary',data->'quality'->'summary')) from public.monitoring_snapshots where id) monitoring,(select sampled_at from public.monitoring_snapshots where id) sampled_at,(select count(*)::int from public.operational_alerts where status<>'resolved') open_alerts,(select count(*)::int from public.company_import_batches where status in ('validating','pending','running')) active_imports",
          )
        ).rows[0],
        admin_activity: (
          await pool.query(
            "select id,created_at,action,actor_name from directapply_auth.admin_audit_events order by created_at desc,id limit 5",
          )
        ).rows,
        extraction_activity: (
          await pool.query(
            "select * from directapply_auth.recent_extractions()",
          )
        ).rows,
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
        return Response.json(company, {
          status: 201,
          headers: { Location: `/api/admin/companies/${company.id}` },
        });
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
        return Response.json(
          await repository.write(
            actor.id,
            parsed.data,
            match[1],
            parsed.expectedVersion,
          ),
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
