import type { Pool, PoolClient } from "pg";
import { connectGuarded } from "../pg-client.ts";
import { shortCache } from "../short-cache.ts";
import {
  apiEndpoint,
  AtsError,
  atsProviderIds,
  boardStatusIds,
  providers as atsProviders,
  type BoardInput,
  type BoardList,
  type BoardSummary,
  type CompanyBoard,
  type ConnectionResult,
  type MethodActivity,
  type Provider,
} from "../../src/shared/ats.ts";
// Board status (not_verified, verified, connected, disconnected) from the latest
// connection test and the latest fetch times; see public.board_status.
export const boardStatusSql =
  "public.board_status(b.connection_status,b.last_tested_at,b.last_successful_test_at,s.last_fetch_ok_at,s.last_failed_at)";
const selection = `b.*,${boardStatusSql} status,c.name company_name,c.status company_status,(select count(*)::int from public.jobs j where j.board_id=b.id) stored_job_count,(select jsonb_build_object('id',r.id,'status',r.status,'started_at',r.started_at,'completed_at',r.completed_at,'new_jobs',r.new_jobs,'updated_jobs',r.updated_jobs,'unchanged_jobs',r.unchanged_jobs,'snapshot_complete',r.snapshot_complete) from public.job_ingestion_runs r where r.board_id=b.id order by r.started_at desc,r.id desc limit 1) last_ingestion`,
  join =
    "from public.company_boards b join public.companies c on c.id=b.company_id left join public.sync_board_settings s on s.board_id=b.id";
const summary = (where: string) =>
  `select count(*)::int total,count(*) filter(where b.is_enabled)::int enabled,count(*) filter(where st='not_verified')::int not_verified,count(*) filter(where st='verified')::int verified,count(*) filter(where st='connected')::int connected,count(*) filter(where st='disconnected')::int disconnected from (select b.*,${boardStatusSql} st from public.company_boards b left join public.sync_board_settings s on s.board_id=b.id) b ${where}`;
const emptyActivity: MethodActivity = {
  companies: 0,
  boards: 0,
  ok_24h: 0,
  partial_24h: 0,
  failed_24h: 0,
  not_fetched_24h: 0,
  ever_ok: 0,
  verified: 0,
};
// Per method, over enabled boards of active companies: distinct companies, and
// each board counted once by its latest finished (or retrying) sync run. That
// run counts for the last 24 hours only if it finished or started within them.
// One pass; the lateral lookup uses sync_run_board_history (board_id, scheduled_at desc).
export const methodActivitySql = `
with boards as (
  select b.id, b.provider, b.company_id,
    s.last_fetch_ok_at is not null ever_ok,
    b.last_successful_test_at is not null verified
  from public.company_boards b
  join public.companies c on c.id = b.company_id
  left join public.sync_board_settings s on s.board_id = b.id
  where b.is_enabled and c.status = 'active'
), latest as (
  select boards.provider, boards.company_id, boards.ever_ok, boards.verified,
    case
      when r.status is null
        or coalesce(r.completed_at, r.started_at, r.scheduled_at) < now() - interval '24 hours'
        then 'not_fetched'
      when r.status = 'completed' then 'ok'
      when r.status = 'partial' then 'partial'
      when r.status = 'failed' or r.error_code is not null then 'failed'
      else 'not_fetched'
    end as outcome
  from boards
  left join lateral (
    select s.status, s.completed_at, s.started_at, s.scheduled_at, s.error_code
    from public.sync_runs s
    where s.board_id = boards.id
      and s.status in ('completed', 'partial', 'failed', 'retry')
    order by s.scheduled_at desc, s.id desc
    limit 1
  ) r on true
), counts as (
  select provider,
    count(distinct company_id)::int companies,
    count(*)::int boards,
    count(*) filter (where outcome = 'ok')::int ok_24h,
    count(*) filter (where outcome = 'partial')::int partial_24h,
    count(*) filter (where outcome = 'failed')::int failed_24h,
    count(*) filter (where outcome = 'not_fetched')::int not_fetched_24h,
    count(*) filter (where ever_ok)::int ever_ok,
    count(*) filter (where verified)::int verified
  from latest
  group by provider
)
select p.provider,
  coalesce(c.companies, 0) companies, coalesce(c.boards, 0) boards,
  coalesce(c.ok_24h, 0) ok_24h, coalesce(c.partial_24h, 0) partial_24h,
  coalesce(c.failed_24h, 0) failed_24h,
  coalesce(c.not_fetched_24h, 0) not_fetched_24h,
  coalesce(c.ever_ok, 0) ever_ok, coalesce(c.verified, 0) verified
from unnest($1::text[]) p(provider)
left join counts c on c.provider = p.provider`;
function dto(row: Record<string, unknown>): CompanyBoard {
  const copy = { ...row };
  for (const field of [
    "created_at",
    "updated_at",
    "last_tested_at",
    "last_successful_test_at",
  ]) {
    if (copy[field] instanceof Date)
      copy[field] = (copy[field] as Date).toISOString();
  }
  return copy as CompanyBoard;
}
export function boardId(id: string) {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id))
    throw new AtsError(400, "INVALID_ID", "Invalid board ID.");
}
export function createBoardRepository(
  pool: Pool,
  scope?: (client: PoolClient) => Promise<void>,
) {
  async function get(id: string) {
    boardId(id);
    const rows = (
      await pool.query(`select ${selection} ${join} where b.id=$1`, [id])
    ).rows;
    if (!rows.length)
      throw new AtsError(404, "NOT_FOUND", "ATS board not found.");
    return dto(rows[0]);
  }
  async function list(params: URLSearchParams): Promise<BoardList> {
    const allowed = [
      "q",
      "provider",
      "status",
      "enabled",
      "company_id",
      "page",
      "page_size",
    ];
    if (
      [...params.keys()].some(
        (key) => !allowed.includes(key) || params.getAll(key).length !== 1,
      )
    )
      throw new AtsError(
        400,
        "INVALID_QUERY",
        "Unsupported or repeated board filters.",
      );
    const q = (params.get("q") ?? "").trim(),
      provider = params.get("provider") ?? "",
      status = params.get("status") ?? "",
      enabled = params.get("enabled") ?? "",
      company = params.get("company_id") ?? "",
      page = Number(params.get("page") || 1),
      size = Number(params.get("page_size") || 25);
    if (
      q.length > 200 ||
      q.includes("\u0000") ||
      (provider && !atsProviderIds.includes(provider as Provider)) ||
      !["", ...boardStatusIds].includes(status) ||
      !["", "true", "false"].includes(enabled) ||
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 1000000 ||
      ![10, 25, 50, 100].includes(size)
    )
      throw new AtsError(
        400,
        "INVALID_QUERY",
        "Choose valid board filters and pagination.",
      );
    if (company) boardId(company);
    const values: unknown[] = [],
      conditions: string[] = [];
    const bind = (value: unknown) => {
      values.push(value);
      return `$${values.length}`;
    };
    if (company) conditions.push(`b.company_id=${bind(company)}`);
    if (q) {
      const term = bind(`%${q.replace(/[\\%_]/g, "\\$&")}%`);
      conditions.push(
        `(c.name ilike ${term} or b.board_identifier ilike ${term})`,
      );
    }
    if (provider) conditions.push(`b.provider=${bind(provider)}`);
    if (status) conditions.push(`${boardStatusSql}=${bind(status)}`);
    if (enabled) conditions.push(`b.is_enabled=${bind(enabled === "true")}`);
    const where = conditions.length ? `where ${conditions.join(" and ")}` : "";
    const client = await pool.connect();
    try {
      await client.query("begin isolation level repeatable read read only");
      const total = (
          await client.query(
            `select count(*)::int total ${join} ${where}`,
            values,
          )
        ).rows[0].total as number,
        pages = Math.max(1, Math.ceil(total / size)),
        current = Math.min(page, pages);
      const items = (
        await client.query(
          `select ${selection} ${join} ${where} order by b.updated_at desc,b.id limit $${values.length + 1} offset $${values.length + 2}`,
          [...values, size, (current - 1) * size],
        )
      ).rows.map(dto);
      const scope = company ? "where company_id=$1" : "",
        scopeValues = company ? [company] : [];
      const counts = (await client.query(summary(scope), scopeValues))
        .rows[0] as BoardSummary;
      const providers = {} as Record<Provider, BoardSummary>;
      for (const id of atsProviderIds)
        providers[id] = (
          await client.query(
            summary(
              `${scope}${scope ? " and" : "where"} provider=$${scopeValues.length + 1}`,
            ),
            [...scopeValues, id],
          )
        ).rows[0];
      await client.query("commit");
      return {
        items,
        summary: counts,
        providers,
        total,
        page: current,
        page_size: size,
        pages,
      };
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }
  async function write(
    actor: string,
    data: Partial<BoardInput>,
    id?: string,
    version?: number,
    test?: ConnectionResult,
  ) {
    const client = await pool.connect();
    try {
      await client.query("begin");
      await scope?.(client);
      await client.query("select set_config('directapply.actor_id',$1,true)", [
        actor,
      ]);
      const fields: Record<string, unknown> = { ...data };
      if (data.provider) {
        fields.api_url = apiEndpoint(data);
        // Only custom boards (JSON API, HTML page) keep per-board settings.
        fields.source_config =
          (data.provider === "json_api" || data.provider === "html_page") &&
          data.source_config
            ? JSON.stringify(data.source_config)
            : null;
      }
      if (test) {
        fields.connection_status = test.status;
        fields.last_tested_at = test.tested_at;
        fields.last_error_code = test.error_code;
        fields.last_error_message = test.error_message;
        fields.last_http_status = test.http_status;
        fields.last_response_time_ms = test.response_time_ms;
        if (test.status === "connected") {
          fields.last_successful_test_at = test.tested_at;
          fields.last_test_job_count = test.job_count;
        }
      }
      const keys = Object.keys(fields);
      let board: string;
      if (id) {
        boardId(id);
        const result = await client.query(
          `update public.company_boards set ${keys.map((key, i) => `${key}=$${i + 1}`).join(",")} where id=$${keys.length + 1} and version=$${keys.length + 2} returning id`,
          [...keys.map((key) => fields[key]), id, version],
        );
        if (!result.rowCount) {
          const exists = await client.query(
            "select id from public.company_boards where id=$1",
            [id],
          );
          throw new AtsError(
            exists.rowCount ? 409 : 404,
            exists.rowCount ? "STALE_VERSION" : "NOT_FOUND",
            exists.rowCount
              ? "This board changed during your request. Reload before saving or testing again."
              : "ATS board not found.",
          );
        }
        board = id;
      } else {
        const result = await client.query(
          `insert into public.company_boards (${keys.join(",")},created_by) values (${[...keys, "created_by"].map((_, i) => `$${i + 1}`).join(",")}) returning id`,
          [...keys.map((key) => fields[key]), actor],
        );
        board = result.rows[0].id;
      }
      // A passed test (ATS tab or save) ends any automatic retests.
      if (test?.status === "connected")
        await client.query(
          "delete from public.board_retests where board_id=$1",
          [board],
        );
      const row = (
        await client.query(`select ${selection} ${join} where b.id=$1`, [board])
      ).rows[0];
      await client.query("commit");
      return dto(row);
    } catch (error) {
      await client.query("rollback");
      const code = (error as { code?: string; constraint?: string }).code;
      if (
        code === "23505" &&
        (error as { constraint?: string }).constraint ===
          "company_boards_identity_key"
      ) {
        const existing = (
          await client.query(
            `select b.id,b.company_id,c.name company_name ${join} where provider=$1 and api_region=$2 and lower(board_identifier)=lower($3)`,
            [data.provider, data.api_region, data.board_identifier],
          )
        ).rows[0];
        const conflict = new AtsError(
          409,
          "DUPLICATE_BOARD",
          "This provider, region and board identifier is already assigned. Review the existing configuration instead of creating a duplicate.",
        );
        conflict.board = existing;
        throw conflict;
      }
      if (code === "23503")
        throw new AtsError(
          404,
          "COMPANY_NOT_FOUND",
          "The company no longer exists.",
        );
      throw error;
    } finally {
      client.release();
    }
  }
  async function withTestLimit<T>(
    actor: string,
    operation: (client: PoolClient) => Promise<T>,
    extractionBoard?: string,
  ): Promise<T> {
    const { client, guard } = await connectGuarded(pool);
    let slot: number | undefined,
      transaction = false;
    try {
      await client.query("begin");
      transaction = true;
      const group = extractionBoard ? "extract" : "ats";
      for (const [key, max] of [
        [`${group}:actor:${actor}`, extractionBoard ? 5 : 10],
        [`${group}:global`, extractionBoard ? 25 : 60],
      ] as const) {
        const now = Date.now();
        const row = (
          await client.query(
            `insert into directapply_auth."rateLimit"(key,count,"lastRequest") values($1,1,$2) on conflict(key) do update set count=case when directapply_auth."rateLimit"."lastRequest"<$2-60000 then 1 else directapply_auth."rateLimit".count+1 end,"lastRequest"=case when directapply_auth."rateLimit"."lastRequest"<$2-60000 then $2 else directapply_auth."rateLimit"."lastRequest" end returning count`,
            [key, now],
          )
        ).rows[0];
        if (row.count > max)
          throw new AtsError(
            429,
            extractionBoard ? "EXTRACTION_RATE_LIMIT" : "TEST_RATE_LIMIT",
            "Too many ATS requests. Wait one minute before trying again.",
          );
      }
      await client.query("commit");
      transaction = false;
      // Hold a transaction-scoped lease across outbound I/O. Transaction poolers
      // retain the backend for this transaction and release the lock on failure.
      await client.query("begin");
      transaction = true;
      if (extractionBoard) {
        const lock = await client.query(
          "select pg_try_advisory_xact_lock(681430117,hashtext($1)) locked",
          [extractionBoard],
        );
        if (!lock.rows[0].locked)
          throw new AtsError(
            409,
            "EXTRACTION_IN_PROGRESS",
            "This board is already being fetched.",
          );
      }
      for (let i = 0; i < (extractionBoard ? 2 : 3); i++) {
        if (
          (
            await client.query(
              "select pg_try_advisory_xact_lock($1,$2) locked",
              [extractionBoard ? 681430116 : 681430115, i],
            )
          ).rows[0].locked
        ) {
          slot = i;
          break;
        }
      }
      if (slot === undefined)
        throw new AtsError(
          429,
          extractionBoard
            ? "EXTRACTION_CONCURRENCY_LIMIT"
            : "TEST_CONCURRENCY_LIMIT",
          "Other ATS requests are running. Try again shortly.",
        );
      const result = await operation(client);
      guard.assertHealthy();
      await client.query("commit");
      transaction = false;
      return result;
    } finally {
      await guard.release(transaction);
    }
  }
  // Dashboard method cards (31 Dec 2026: 17 queries one after another took
  // about 1.5 seconds on every load). Now one count per method in a single
  // grouped query, run beside the activity query, and kept like other counts.
  function overview() {
    return shortCache("boards.overview", 30_000, async () => {
      const ids = Object.keys(atsProviders) as Provider[];
      const [all, grouped, active] = await Promise.all([
        pool.query(summary("")),
        pool.query(
          summary("group by b.provider").replace(
            "select count(*)::int total",
            "select b.provider,count(*)::int total",
          ),
        ),
        pool.query(methodActivitySql, [ids]),
      ]);
      const empty: BoardSummary = {
        ...(all.rows[0] as BoardSummary),
      };
      for (const key of Object.keys(empty)) (empty as any)[key] = 0;
      const result = {} as Record<Provider, BoardSummary>;
      for (const id of ids) result[id] = { ...empty };
      for (const { provider, ...row } of grouped.rows)
        if (provider in result)
          result[provider as Provider] = row as BoardSummary;
      const activity = {} as Record<Provider, MethodActivity>;
      for (const id of ids) activity[id] = { ...emptyActivity };
      for (const { provider, ...row } of active.rows)
        activity[provider as Provider] = row as MethodActivity;
      return {
        summary: all.rows[0] as BoardSummary,
        providers: result,
        activity,
      };
    });
  }
  return { get, list, write, withTestLimit, overview };
}
