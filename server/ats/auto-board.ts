// Saving a company connects its ATS board: when the careers (or website) URL
// is a supported ATS board link, the board is added and tested right away,
// the same way the ATS tab adds one. Nothing is ever removed here.
import type { Pool } from "pg";
import {
  AtsError,
  detectBoard,
  officialBoardUrl,
  providers,
  validateBoard,
  type BoardConfig,
  type Provider,
} from "../../src/shared/ats.ts";
import { createBoardRepository } from "./repository.ts";
import { testConnection } from "./tester.ts";
import type { AtsFetch } from "./http.ts";
import { createSyncRepository } from "../sync/repository.ts";
import {
  queueFirstFetch,
  retestDelayMinutes,
  scheduleRetest,
} from "./board-retest.ts";

export type AutoBoardResult =
  | { status: "none" }
  | {
      status: "created" | "exists" | "conflict" | "failed";
      provider: Provider;
      label: string;
      board_identifier: string;
      board_id: string | null;
      /** Set when the board was created and tested now. */
      test: {
        status: "connected" | "failed";
        job_count: number | null;
        error_code: string | null;
        error_message: string | null;
      } | null;
      /** After a pass: the first fetch was queued (it makes the board Connected). */
      first_fetch?: "queued" | "not_queued";
      /** After a fail: minutes until the automatic retest. */
      retest_in_minutes?: number;
      message: string;
    };

const sentence = (text: string) => text.trim().replace(/[.!?]?$/, ".");

type CompanyUrls = {
  id: string;
  name: string;
  careers_url?: string | null;
  website_url?: string | null;
};

/** The first supported ATS board among the company's URLs, if any. */
export function detectCompanyBoard(company: Omit<CompanyUrls, "id" | "name">) {
  for (const url of [company.careers_url, company.website_url]) {
    if (!url) continue;
    const hit = detectBoard(url);
    if (hit.status === "supported") return hit;
  }
  return null;
}

/** Companies whose ATS link is supported but whose board was never added. */
export async function missingBoards(pool: Pool) {
  const rows = (
    await pool.query(
      "select c.id,c.name,c.careers_url,c.website_url from public.companies c where c.careers_url is not null or c.website_url is not null order by c.created_at,c.id",
    )
  ).rows as CompanyUrls[];
  const out: {
    company: CompanyUrls;
    provider: Provider;
    board_identifier: string;
    api_region: string;
    action: "create" | "conflict";
  }[] = [];
  for (const company of rows) {
    const hit = detectCompanyBoard(company);
    if (!hit) continue;
    const owner = (
      await pool.query(
        "select company_id from public.company_boards where provider=$1 and api_region=$2 and lower(board_identifier)=lower($3)",
        [
          hit.config.provider,
          hit.config.api_region,
          hit.config.board_identifier,
        ],
      )
    ).rows[0];
    if (owner?.company_id === company.id) continue;
    out.push({
      company,
      provider: hit.config.provider,
      board_identifier: hit.config.board_identifier,
      api_region: hit.config.api_region,
      action: owner ? "conflict" : "create",
    });
  }
  return out;
}

export async function autoConnectBoard(
  pool: Pool,
  actor: string,
  company: CompanyUrls,
  fetcher: AtsFetch = fetch,
  options: { test?: boolean; timeoutMs?: number } = {},
): Promise<AutoBoardResult> {
  const hit = detectCompanyBoard(company);
  if (!hit) return { status: "none" };
  const config: BoardConfig = hit.config,
    label = providers[config.provider].label,
    base = {
      provider: config.provider,
      label,
      board_identifier: config.board_identifier,
    };
  const existing = (
    await pool.query(
      "select id,company_id from public.company_boards where provider=$1 and api_region=$2 and lower(board_identifier)=lower($3)",
      [config.provider, config.api_region, config.board_identifier],
    )
  ).rows[0];
  if (existing)
    return existing.company_id === company.id
      ? {
          status: "exists",
          ...base,
          board_id: existing.id,
          test: null,
          message: `${label} board is already connected to this company.`,
        }
      : {
          status: "conflict",
          ...base,
          board_id: null,
          test: null,
          message: `This ${label} board already belongs to another company, so it wasn't added.`,
        };
  const boards = createBoardRepository(pool);
  let board;
  try {
    const parsed = validateBoard({
      company_id: company.id,
      board_name: (company.name + " careers").slice(0, 200),
      provider: config.provider,
      board_identifier: config.board_identifier,
      api_region: config.api_region,
      board_url: officialBoardUrl(config),
      ...(config.source_config ? { source_config: config.source_config } : {}),
      is_enabled: true,
    });
    board = await boards.write(actor, parsed.data);
  } catch (error) {
    // Another save added the same board at the same moment.
    if (error instanceof AtsError && error.code === "DUPLICATE_BOARD")
      return autoConnectBoard(pool, actor, company, fetcher, {
        ...options,
        test: false,
      });
    return {
      status: "failed",
      ...base,
      board_id: null,
      test: null,
      message: `The ${label} board couldn't be added: ${(error as Error).message}`,
    };
  }
  if (options.test === false)
    return {
      status: "created",
      ...base,
      board_id: board.id,
      test: null,
      message: `${label} board added. Test it in the ATS tab.`,
    };
  let result;
  try {
    result = await boards.withTestLimit(actor, () =>
      testConnection(board, fetcher, { timeoutMs: options.timeoutMs ?? 10000 }),
    );
    await boards.write(actor, {}, board.id, board.version, result);
  } catch (error) {
    // The board stays added and Not verified; it is retested by itself.
    await scheduleRetest(pool, board.id, {
      code: (error as { code?: string }).code ?? "TEST_FAILED",
      message: (error as Error).message,
    }).catch(() => {});
    return {
      status: "created",
      ...base,
      board_id: board.id,
      test: {
        status: "failed",
        job_count: null,
        error_code: (error as { code?: string }).code ?? "TEST_FAILED",
        error_message: (error as Error).message,
      },
      retest_in_minutes: retestDelayMinutes(0),
      message: `${label} board added, test failed: ${sentence((error as Error).message)} It will be tested again in ${retestDelayMinutes(0)} minutes.`,
    };
  }
  const test = {
    status: result.status,
    job_count: result.job_count,
    error_code: result.error_code,
    error_message: result.error_message,
  };
  if (result.status === "connected") {
    // Verified: queue the first real fetch now, on the normal sync path.
    const queued = await queueFirstFetch(
      createSyncRepository(pool).enqueue,
      board.id,
      actor,
    );
    return {
      status: "created",
      ...base,
      board_id: board.id,
      test,
      first_fetch: queued ? "queued" : "not_queued",
      message: queued
        ? `${label} board added → tested ✓ (${result.job_count ?? 0} open jobs) → first fetch queued.`
        : `${label} board added and tested: ${result.job_count ?? 0} open jobs.`,
    };
  }
  await scheduleRetest(pool, board.id, {
    code: result.error_code,
    message: result.error_message,
  });
  return {
    status: "created",
    ...base,
    board_id: board.id,
    test,
    retest_in_minutes: retestDelayMinutes(0),
    message: `${label} board added, test failed: ${sentence(result.error_message ?? result.error_code ?? "unknown error")} It will be tested again in ${retestDelayMinutes(0)} minutes.`,
  };
}
