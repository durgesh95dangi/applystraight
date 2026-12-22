import { createCompanyScheduleRepository } from "./company-schedules.ts";
import type { Pool } from "pg";
import { readJson } from "../input.ts";
import { CompanyError } from "../../src/shared/companies.ts";
import { atsProviderIds, type Provider } from "../../src/shared/ats.ts";
import { createSyncRepository, publicSyncRun } from "./repository.ts";
import { heldDraftCountsSql } from "../jobs/publication-rules.ts";
import { scanSettingKeys, syncDefaults } from "../../src/shared/sync.ts";
export function createSyncService(
  pool: Pool,
  authorize: (request: Request) => Promise<{ id: string }>,
) {
  const repo = createSyncRepository(pool);
  return async (request: Request, path: string) => {
    const actor = await authorize(request),
      url = new URL(request.url),
      method = request.method;
    const providerSync = /^\/api\/admin\/sync\/providers\/([^/]+)\/run$/.exec(
      path,
    );
    if (providerSync) {
      if (method !== "POST")
        return Response.json(
          { error: "Method not allowed" },
          { status: 405, headers: { Allow: "POST" } },
        );
      const provider = providerSync[1];
      if (!atsProviderIds.includes(provider as Provider))
        throw new CompanyError(
          400,
          "INVALID_INPUT",
          "Choose a supported ATS provider.",
        );
      const limit = (
        await pool.query(
          'insert into directapply_auth."rateLimit"(key,count,"lastRequest") values($1,1,$2) on conflict(key) do update set count=case when directapply_auth."rateLimit"."lastRequest"<$2-60000 then 1 else directapply_auth."rateLimit".count+1 end,"lastRequest"=case when directapply_auth."rateLimit"."lastRequest"<$2-60000 then $2 else directapply_auth."rateLimit"."lastRequest" end returning count',
          ["provider-sync:" + actor.id + ":" + provider, Date.now()],
        )
      ).rows[0];
      if (limit.count > 1)
        throw new CompanyError(
          429,
          "RATE_LIMIT",
          "This ATS sync was just requested. Wait one minute before requesting it again.",
        );
      const result = await repo.enqueueProvider(provider as Provider, actor.id);
      if (!result.boards)
        throw new CompanyError(
          409,
          "NO_ELIGIBLE_BOARDS",
          "No active companies have an enabled, connected board for this ATS.",
        );
      return Response.json(result, { status: 202 });
    }
    const companySchedule = /^\/api\/admin\/companies\/([^/]+)\/sync$/.exec(
      path,
    );
    if (companySchedule) {
      const schedules = createCompanyScheduleRepository(pool);
      if (method === "GET")
        return Response.json(await schedules.get(companySchedule[1]));
      if (method === "PATCH")
        return Response.json(
          await schedules.save(
            companySchedule[1],
            actor.id,
            await readJson(request),
          ),
        );
      if (method === "POST") {
        const company = await schedules.get(companySchedule[1]);
        if (company.company.status !== "active")
          throw new CompanyError(
            409,
            "INELIGIBLE_COMPANY",
            "Activate the company before synchronizing.",
          );
        const limit = (
          await pool.query(
            'insert into directapply_auth."rateLimit"(key,count,"lastRequest") values($1,1,$2) on conflict(key) do update set count=case when directapply_auth."rateLimit"."lastRequest"<$2-60000 then 1 else directapply_auth."rateLimit".count+1 end,"lastRequest"=case when directapply_auth."rateLimit"."lastRequest"<$2-60000 then $2 else directapply_auth."rateLimit"."lastRequest" end returning count',
            ["company-sync:" + actor.id, Date.now()],
          )
        ).rows[0];
        if (limit.count > 8)
          throw new CompanyError(
            429,
            "RATE_LIMIT",
            "Wait one minute before synchronizing again.",
          );
        const boards = (
          await pool.query(
            "select id from public.company_boards where company_id=$1 and is_enabled and last_successful_test_at is not null order by id limit 101",
            [companySchedule[1]],
          )
        ).rows;
        if (!boards.length || boards.length > 100)
          throw new CompanyError(
            409,
            "INELIGIBLE_COMPANY",
            "Configure between one and 100 enabled, connected boards.",
          );
        const client = await pool.connect();
        try {
          await client.query("begin");
          const runs = [];
          for (const b of boards)
            runs.push(
              publicSyncRun(
                await repo.enqueue(b.id, actor.id, "manual_sync", client),
              ),
            );
          await client.query("commit");
          return Response.json({ runs }, { status: 202 });
        } catch (error) {
          await client.query("rollback");
          throw error;
        } finally {
          client.release();
        }
      }
      return Response.json({ error: "Method not allowed" }, { status: 405 });
    }
    if (path === "/api/admin/sync/scan-schedule") {
      // Posting-score grades and scan cycles for the daily + priority workers.
      if (method === "PATCH") {
        const raw = (await readJson(request)) as Record<string, unknown>;
        if (
          !raw ||
          typeof raw !== "object" ||
          Object.keys(raw).some(
            (k) =>
              k !== "version" &&
              !(scanSettingKeys as readonly string[]).includes(k),
          )
        )
          throw new CompanyError(
            400,
            "INVALID_INPUT",
            "Submit scan schedule settings.",
          );
        await repo.saveSettings(actor.id, raw);
        // New cutoffs apply now, not at the next hourly refresh.
        await pool.query("select directapply_auth.refresh_company_grades()");
      } else if (method !== "GET")
        return Response.json({ error: "Method not allowed" }, { status: 405 });
      const current = await repo.settings();
      const settings = Object.fromEntries(
        scanSettingKeys.map((k) => [
          k,
          Number(current.configuration[k] ?? syncDefaults[k]),
        ]),
      );
      const grades = (
        await pool.query(
          `select coalesce(coalesce(s.grade_override,s.grade),'D') grade,count(*)::int companies,
             count(*) filter(where s.grade_override is not null)::int pinned,
             count(*) filter(where s.grade_override is null and s.boost_until>clock_timestamp() and s.score_grade<>s.grade)::int boosted
           from public.companies c left join public.company_sync_schedules s on s.company_id=c.id
           where c.status='active' and coalesce(s.enabled,false) group by 1 order by 1`,
        )
      ).rows;
      return Response.json({ version: current.version, settings, grades });
    }
    if (path === "/api/admin/sync/publication") {
      // Auto-publish switch and the extra fields a job needs before posting.
      if (method === "PATCH") {
        const raw = (await readJson(request)) as Record<string, unknown>;
        if (
          !raw ||
          typeof raw !== "object" ||
          Object.keys(raw).some(
            (k) =>
              ![
                "version",
                "publication_policy",
                "publication_requirements",
              ].includes(k),
          )
        )
          throw new CompanyError(
            400,
            "INVALID_INPUT",
            "Submit auto-publish settings.",
          );
        await repo.saveSettings(actor.id, raw);
      } else if (method !== "GET")
        return Response.json({ error: "Method not allowed" }, { status: 405 });
      const current = await repo.settings();
      const held = (await pool.query(heldDraftCountsSql())).rows[0];
      return Response.json({
        version: current.version,
        publication_policy: current.configuration.publication_policy ?? "draft",
        publication_requirements: {
          ...syncDefaults.publication_requirements,
          ...(current.configuration.publication_requirements ?? {}),
        },
        held,
        draft_boards: (
          await pool.query(
            "select count(*)::int n from public.sync_board_settings where publication_policy='draft'",
          )
        ).rows[0].n,
      });
    }
    if (path === "/api/admin/sync" && method === "GET")
      return Response.json(await repo.overview(url.searchParams));
    const board = /^\/api\/admin\/boards\/([^/]+)\/sync$/.exec(path);
    if (board) {
      if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(board[1]))
        throw new CompanyError(400, "INVALID_INPUT", "Invalid board ID.");
      if (method === "GET") {
        const r = await pool.query(
          "select b.company_id,b.board_name,c.name company_name,(select count(*)::int from public.jobs j where j.board_id=b.id and j.source_status='active') active_jobs,(select status from public.sync_runs r where r.board_id=b.id order by scheduled_at desc limit 1) latest_status from public.company_boards b join public.companies c on c.id=b.company_id where b.id=$1",
          [board[1]],
        );
        return Response.json(r.rows[0] ?? {});
      }
      return Response.json(
        { error: "Use the company synchronization endpoint." },
        { status: 405 },
      );
    }
    const run =
      /^\/api\/admin\/sync\/([0-9a-f-]+)(?:\/(cancel|retry|approve|priority))?$/.exec(
        path,
      );
    if (run) {
      if (method === "GET" && !run[2])
        return Response.json(await repo.detail(run[1]));
      if (method === "POST" && run[2]) {
        const rate = (
          await pool.query(
            'insert into directapply_auth."rateLimit"(key,count,"lastRequest") values($1,1,$2) on conflict(key) do update set count=case when directapply_auth."rateLimit"."lastRequest"<$2-60000 then 1 else directapply_auth."rateLimit".count+1 end,"lastRequest"=case when directapply_auth."rateLimit"."lastRequest"<$2-60000 then $2 else directapply_auth."rateLimit"."lastRequest" end returning count',
            ["sync-action:" + actor.id, Date.now()],
          )
        ).rows[0];
        if (rate.count > 30)
          throw new CompanyError(
            429,
            "RATE_LIMIT",
            "Wait one minute before another queue action.",
          );
        const input = await readJson(request);
        if (
          !input ||
          typeof input !== "object" ||
          Array.isArray(input) ||
          Object.keys(input).some(
            (k) => k !== (run[2] === "priority" ? "priority" : "reason"),
          )
        )
          throw new CompanyError(400, "INVALID_INPUT", "Unknown task input.");
        await repo.action(
          run[1],
          run[2],
          actor.id,
          run[2] === "priority"
            ? (input as { priority?: unknown }).priority
            : (input as { reason?: unknown }).reason,
        );
        return Response.json({ saved: true });
      }
    }
    return Response.json(
      { error: "Unknown synchronization route" },
      { status: 404 },
    );
  };
}
