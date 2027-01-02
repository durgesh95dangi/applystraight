import type { Pool } from "pg";
import {
  AtsError,
  providers,
  type CompanyBoard,
} from "../../../src/shared/ats.ts";
import { createAudit } from "../../security.ts";
import { createBoardRepository } from "../repository.ts";
import type { AtsFetch } from "../http.ts";
import { importLookup } from "./import-lookup.ts";
import { extractJobs } from "./engine.ts";
import { extractionPreview } from "./preview.ts";

// Both temporary previews and permanent imports use this single provider request path.
export async function fetchBoardJobs(
  repository: ReturnType<typeof createBoardRepository>,
  board: CompanyBoard,
  actor: string,
  fetcher?: AtsFetch,
  selectiveGreenhouse = false,
) {
  return repository.withTestLimit(
    actor,
    async (client) => {
      const key = "extract:cooldown:" + board.id;
      const cooldown = await client.query(
        'select "lastRequest" from directapply_auth."rateLimit" where key=$1',
        [key],
      );
      const remaining = Number(cooldown.rows[0]?.lastRequest) - Date.now();
      if (remaining > 0)
        throw new AtsError(
          429,
          "PROVIDER_COOLDOWN",
          "The provider requested a pause. Try again shortly.",
          Math.ceil(remaining / 1000),
        );
      const lookup = importLookup(client, board);
      const result = await extractJobs(board, fetcher, {
        greenhouseExistingIds: selectiveGreenhouse
          ? lookup.existingIds
          : undefined,
        needsPostingDate: lookup.needsPostingDate,
        needsDetail: lookup.needsDetail,
        siteKnown: lookup.siteKnown,
        // An admin waits on this request: keep it to 60 s for every provider.
        maxDurationMs: 60000,
      });
      const wait =
        result.error?.retry_after_ms ??
        (result.http_status === 429 ? 60000 : 0);
      if (wait > 0)
        await client.query(
          'insert into directapply_auth."rateLimit"(key,count,"lastRequest") values($1,1,$2) on conflict(key) do update set "lastRequest"=excluded."lastRequest"',
          [key, Math.min(Number.MAX_SAFE_INTEGER, Date.now() + wait)],
        );
      return result;
    },
    board.id,
  );
}

export function extractionEligible(board: CompanyBoard, version: unknown) {
  if (board.company_status !== "active")
    throw new AtsError(
      409,
      "COMPANY_INACTIVE",
      "Activate the company before fetching jobs.",
    );
  if (!providers[board.provider].extractionEndpoint)
    throw new AtsError(
      422,
      "UNSUPPORTED_EXTRACTION",
      "Job extraction is unavailable for this provider.",
    );
  if (!board.is_enabled)
    throw new AtsError(
      409,
      "BOARD_DISABLED",
      "Enable the board before fetching jobs.",
    );
  if (!board.last_successful_test_at)
    throw new AtsError(
      409,
      "BOARD_UNVERIFIED",
      "Test this board successfully before fetching jobs.",
    );
  if (version !== board.version)
    throw new AtsError(
      409,
      "STALE_VERSION",
      "The board configuration changed. Refresh the board and fetch again.",
    );
}
export function createExtractionService(
  pool: Pool,
  repository: ReturnType<typeof createBoardRepository>,
  fetcher?: AtsFetch,
  cache?: ReturnType<
    typeof import("../../normalization/temporary.ts").temporaryExtractions
  >,
) {
  const audit = createAudit(pool);
  return async (
    id: string,
    actor: string,
    version: unknown,
    reauthorize: () => Promise<{ id: string }>,
  ) => {
    const board = await repository.get(id);
    await audit("ats.extraction_started", "success", actor, id);
    try {
      extractionEligible(board, version);
      const result = await fetchBoardJobs(repository, board, actor, fetcher);
      const current = await reauthorize();
      if (current.id !== actor)
        throw new AtsError(
          403,
          "SESSION_CHANGED",
          "The administrator session changed.",
        );
      const latest = await repository.get(id);
      extractionEligible(latest, version);
      const preview = extractionPreview(
        result,
        latest.company_name,
        latest.board_name,
      );
      await audit(
        `ats.extraction_${result.status}`,
        result.status === "failed" ? "failure" : "success",
        actor,
        id,
      );
      return Response.json({
        ...preview,
        ...cache?.save(actor, id, latest.version, result, preview.jobs.length),
      });
    } catch (error) {
      await audit("ats.extraction_failed", "failure", actor, id);
      throw error;
    }
  };
}
