import type { Pool } from "pg";
import {
  IngestionError,
  type JobStatistics,
  type StoredJobsList,
} from "../../src/shared/jobs.ts";
import { runColumns, runDto } from "./runs.ts";
import {
  createManagementQueries,
  type PeriodScope,
} from "./management-queries.ts";
export const uuid = (value: string) =>
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
const invalid = () => {
  throw new IngestionError(
    400,
    "INVALID_QUERY",
    "Choose valid job filters and pagination.",
  );
};
export function createJobQueries(pool: Pool) {
  function parameters(params: URLSearchParams, history = false) {
    const allowed = history
      ? ["company_id", "board_id", "page", "page_size"]
      : [
          "q",
          "company_id",
          "provider",
          "source_status",
          "visibility_status",
          "sort",
          "page",
          "page_size",
        ];
    if (
      [...params.keys()].some(
        (key) => !allowed.includes(key) || params.getAll(key).length !== 1,
      )
    )
      invalid();
    const company = params.get("company_id") || "",
      board = params.get("board_id") || "",
      page = Number(params.get("page") || 1),
      size = Number(params.get("page_size") || 25);
    if (
      (company && !uuid(company)) ||
      (board && !uuid(board)) ||
      !Number.isInteger(page) ||
      page < 1 ||
      page > 100000 ||
      ![10, 25, 50, 100].includes(size)
    )
      invalid();
    return { company, board, page, size };
  }
  async function history(params: URLSearchParams) {
    const { company, board, page, size } = parameters(params, true),
      values: unknown[] = [],
      where: string[] = [];
    if (company) {
      values.push(company);
      where.push(`r.company_id=$${values.length}`);
    }
    if (board) {
      values.push(board);
      where.push(`r.board_id=$${values.length}`);
    }
    const filter = where.length ? "where " + where.join(" and ") : "";
    const count = (
      await pool.query(
        `select count(*)::int total from public.job_ingestion_runs r ${filter}`,
        values,
      )
    ).rows[0].total;
    const rows = await pool.query(
      `select ${runColumns},c.name company_name,b.board_name,coalesce(u.name,'System worker') triggered_by_name from public.job_ingestion_runs r left join public.companies c on c.id=r.company_id left join public.company_boards b on b.id=r.board_id left join directapply_auth."user" u on u.id=r.triggered_by ${filter} order by r.started_at desc,r.id desc limit $${values.length + 1} offset $${values.length + 2}`,
      [...values, size, (page - 1) * size],
    );
    return {
      items: rows.rows.map(runDto),
      total: count,
      page,
      pages: Math.max(1, Math.ceil(count / size)),
      page_size: size,
    };
  }
  async function statistics(
    company?: string,
    scope?: PeriodScope,
  ): Promise<JobStatistics> {
    return createManagementQueries(pool).statistics(company, scope);
  }
  async function list(params: URLSearchParams): Promise<StoredJobsList> {
    return createManagementQueries(pool).list(params);
  }
  return { list, history, statistics };
}
