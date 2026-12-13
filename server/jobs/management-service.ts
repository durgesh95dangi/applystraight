import type { Pool } from "pg";
import { readJson } from "../input.ts";
import { IngestionError } from "../../src/shared/jobs.ts";
import { createJobManagement } from "./management.ts";
import { createManagementQueries } from "./management-queries.ts";
import { createDuplicateManagement } from "./duplicate-management.ts";
import { createJobReportsAdmin } from "./management-reports.ts";
import { object, allow, reason, fail } from "./management-validation.ts";
import { uuid } from "./queries.ts";
export function createJobManagementService(
  pool: Pool,
  authorize: (request: Request) => Promise<{ id: string }>,
) {
  const management = createJobManagement(pool),
    queries = createManagementQueries(pool),
    duplicates = createDuplicateManagement(pool),
    reports = createJobReportsAdmin(pool);
  async function limit(actor: string) {
    const row = (
      await pool.query(
        'insert into directapply_auth."rateLimit"(key,count,"lastRequest") values($1,1,$2) on conflict(key) do update set count=case when directapply_auth."rateLimit"."lastRequest"<$2-60000 then 1 else directapply_auth."rateLimit".count+1 end,"lastRequest"=case when directapply_auth."rateLimit"."lastRequest"<$2-60000 then $2 else directapply_auth."rateLimit"."lastRequest" end returning count',
        ["job-management:" + actor, Date.now()],
      )
    ).rows[0];
    if (row.count > 60)
      fail("Too many job operations. Wait one minute.", "RATE_LIMIT", 429);
  }
  return async (request: Request, path: string) => {
    const actor = await authorize(request),
      params = new URL(request.url).searchParams;
    if (request.method === "GET") {
      if (path === "/api/admin/jobs")
        return Response.json(await queries.list(params));
      if (path === "/api/admin/jobs/reports")
        return Response.json(await reports.list(params));
      if (path === "/api/admin/jobs/duplicates")
        return Response.json(await queries.duplicates(params));
      if (path === "/api/admin/jobs/statistics") {
        if (
          params.size > 1 ||
          [...params.keys()].some((key) => key !== "company_id") ||
          params.getAll("company_id").length > 1 ||
          (params.get("company_id") && !uuid(params.get("company_id")!))
        )
          fail("Invalid statistics filter.");
        return Response.json(
          await queries.statistics(params.get("company_id") ?? undefined),
        );
      }
      const match =
        /^\/api\/admin\/jobs\/([0-9a-f-]{36})(?:\/(source|activity|overrides))?$/.exec(
          path,
        );
      if (!match || !uuid(match[1]))
        return Response.json({ error: "Unknown job route" }, { status: 404 });
      if (match[2] === "activity" || match[2] === "overrides") {
        if (
          [...params.keys()].some((key) => key !== "page") ||
          params.getAll("page").length > 1
        )
          fail("Invalid history query.");
        return Response.json({
          items: await queries[match[2]](
            match[1],
            Number(params.get("page") || 1),
          ),
        });
      }
      if (params.size)
        fail("This detail route does not accept query parameters.");
      if (match[2] === "source") {
        const row = (
          await pool.query(
            "select source_provider,raw_source_data,source_metadata,accepted_input,source_content_hash,source_updated_at,captured_at from directapply_auth.job_source_payloads where job_id=$1",
            [match[1]],
          )
        ).rows[0];
        if (!row) fail("Stored source not found.", "NOT_FOUND", 404);
        await authorize(request);
        return Response.json(row);
      }
      return Response.json(await queries.detail(match[1]));
    }
    if (!["POST", "PATCH"].includes(request.method))
      return Response.json({ error: "Method not allowed" }, { status: 405 });
    if (params.size) fail("Job mutations do not accept query parameters.");
    await limit(actor.id);
    const body = await readJson(request);
    if (path === "/api/admin/jobs/normalize" && request.method === "POST")
      return Response.json(await management.normalizeManual(body));
    if (path === "/api/admin/jobs" && request.method === "POST") {
      const result = await management.manual(actor.id, body);
      await authorize(request);
      return Response.json(
        "id" in result ? await queries.detail(result.id!) : result,
        { status: "id" in result ? 201 : 200 },
      );
    }
    if (path === "/api/admin/jobs/bulk" && request.method === "POST") {
      const raw = object(body);
      allow(raw, ["jobs", "action", "reason"]);
      if (
        !Array.isArray(raw.jobs) ||
        raw.jobs.length < 1 ||
        raw.jobs.length > 50
      )
        fail("Select between 1 and 50 jobs.", "BATCH_LIMIT");
      const operation = String(raw.action);
      if (
        ![
          "publish",
          "unpublish",
          "hide",
          "restore",
          "renormalize",
          "close",
        ].includes(operation)
      )
        fail("Unsupported bulk action.");
      const why = reason(raw.reason),
        seen = new Set<string>(),
        selected = (raw.jobs as unknown[]).map((item) => {
          const value = object(item);
          allow(value, ["id", "expected_version"]);
          if (
            typeof value.id !== "string" ||
            !uuid(value.id) ||
            seen.has(value.id)
          )
            fail("Select unique valid job IDs.");
          seen.add(value.id as string);
          if (
            !Number.isSafeInteger(value.expected_version) ||
            Number(value.expected_version) < 1
          )
            fail("Reload all selected jobs before the bulk action.");
          return {
            id: value.id as string,
            expected_version: value.expected_version,
          };
        });
      const results = [];
      for (const item of selected) {
        await authorize(request);
        try {
          await management.action(actor.id, item.id, {
            expected_version: item.expected_version,
            action: operation,
            reason: why,
          });
          results.push({ id: item.id, success: true });
        } catch (error) {
          results.push({
            id: item.id,
            success: false,
            error:
              error instanceof IngestionError
                ? error.message
                : "This record could not be processed safely.",
            code:
              error instanceof IngestionError ? error.code : "OPERATION_FAILED",
          });
        }
      }
      return Response.json({
        requested: results.length,
        succeeded: results.filter((result) => result.success).length,
        failed: results.filter((result) => !result.success).length,
        results,
      });
    }
    const duplicate = /^\/api\/admin\/jobs\/duplicates\/([0-9a-f-]{36})$/.exec(
      path,
    );
    if (duplicate && request.method === "POST")
      return Response.json(await duplicates(actor.id, duplicate[1], body));
    const reportAction =
      /^\/api\/admin\/jobs\/reports\/([0-9a-f-]{36})\/actions$/.exec(path);
    if (reportAction && request.method === "POST")
      return Response.json(await reports.act(actor.id, reportAction[1], body));
    const match =
      /^\/api\/admin\/jobs\/([0-9a-f-]{36})(?:\/(actions|overrides|reviews)(?:\/([0-9a-f-]{36}))?)?$/.exec(
        path,
      );
    if (!match || !uuid(match[1]))
      return Response.json({ error: "Unknown job route" }, { status: 404 });
    if (!match[2] && request.method === "PATCH") {
      const result = await management.manual(actor.id, body, match[1]);
      if ("duplicate_warning" in result) return Response.json(result);
    } else if (match[2] === "actions" && request.method === "POST")
      await management.action(actor.id, match[1], body);
    else if (match[2] === "overrides" && !match[3] && request.method === "POST")
      await management.overrides(actor.id, match[1], body);
    else if (match[2] === "overrides" && match[3] && request.method === "POST")
      await management.overrideDecision(actor.id, match[1], match[3], body);
    else if (match[2] === "reviews" && match[3] && request.method === "POST")
      await management.reviewIssue(actor.id, match[1], match[3], body);
    else return Response.json({ error: "Method not allowed" }, { status: 405 });
    await authorize(request);
    return Response.json(await queries.detail(match[1]));
  };
}
