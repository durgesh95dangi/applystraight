import { createAdmissionPolicy } from "./admission.ts";
import { loadConfiguration } from "../intelligence/repository.ts";
import type { ImportDecision, ImportForecast } from "../../src/shared/jobs.ts";
import type { Pool } from "pg";
import { IngestionError, type IngestionRun } from "../../src/shared/jobs.ts";
import { AtsError } from "../../src/shared/ats.ts";
import { AccessError } from "../security.ts";
import type { NormalizationInput } from "../../src/shared/normalization.ts";
import type { ExtractionSummary } from "../../src/shared/extraction.ts";
import { readJson } from "../input.ts";
import { createBoardRepository } from "../ats/repository.ts";
import {
  extractionEligible,
  fetchBoardJobs,
} from "../ats/extraction/service.ts";
import type { AtsFetch } from "../ats/http.ts";
import { createNormalizationRepository } from "../normalization/repository.ts";
import { Normalizer } from "../normalization/engine.ts";
import { temporaryExtractions } from "../normalization/temporary.ts";
import { createJobRepository } from "./repository.ts";
import { createRunRepository } from "./runs.ts";
import { createJobQueries, uuid } from "./queries.ts";
export function createIngestionService(
  pool: Pool,
  authorize: (request: Request) => Promise<{ id: string }>,
  secret: string,
  fetcher?: AtsFetch,
) {
  const boards = createBoardRepository(pool),
    rules = createNormalizationRepository(pool),
    runs = createRunRepository(pool),
    jobs = createJobRepository(pool),
    queries = createJobQueries(pool),
    previews = temporaryExtractions(secret);
  return async (request: Request, path: string) => {
    const actor = await authorize(request),
      params = new URL(request.url).searchParams;
    const respond = async (run: IngestionRun) => {
      const current = await authorize(request);
      if (current.id !== actor.id)
        throw new IngestionError(
          403,
          "SESSION_CHANGED",
          "The administrator session changed.",
        );
      return Response.json(run);
    };
    if (path === "/api/admin/jobs" && request.method === "GET")
      return Response.json(await queries.list(params));
    if (path === "/api/admin/ingestions" && request.method === "GET")
      return Response.json(await queries.history(params));
    const detail = /^\/api\/admin\/ingestions\/([0-9a-f-]{36})$/.exec(path);
    if (detail && request.method === "GET") {
      if (params.size || !uuid(detail[1]))
        throw new IngestionError(
          400,
          "INVALID_QUERY",
          "Choose a valid ingestion run.",
        );
      return Response.json(await runs.get(detail[1]));
    }
    const live = /^\/api\/admin\/boards\/([0-9a-f-]{36})\/import$/.exec(path),
      preview = /^\/api\/admin\/ingestion\/previews\/([0-9a-f-]{36})$/.exec(
        path,
      );
    if (!live && !preview)
      return Response.json(
        { error: "Unknown ingestion route" },
        { status: 404 },
      );
    if (request.method !== "POST")
      return Response.json({ error: "Method not allowed" }, { status: 405 });
    if (params.size)
      throw new IngestionError(
        400,
        "INVALID_QUERY",
        "Imports do not accept query parameters.",
      );
    const body = await readJson(request),
      allowed = live ? "expected_version" : "expected_normalization_version";
    const forecast =
      !!live &&
      !!body &&
      typeof body === "object" &&
      "dry_run" in body &&
      body.dry_run === true;
    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body) ||
      Object.keys(body).length !== (forecast ? 2 : 1) ||
      !(allowed in body)
    )
      throw new IngestionError(
        400,
        "PROTECTED_FIELDS",
        "Submit only the current version. Job records and source payloads are server managed.",
      );
    const version = (body as Record<string, unknown>)[allowed];
    const entry = preview ? previews.read(preview[1], actor.id) : null;
    const board = await boards.get(live ? live[1] : entry!.board);
    if (forecast) {
      extractionEligible(board, version);
      const result = await fetchBoardJobs(
        boards,
        board,
        actor.id,
        fetcher,
        true,
      );
      if (result.status === "failed")
        throw new IngestionError(
          502,
          "PREVIEW_FAILED",
          result.error?.message ?? "Board extraction failed.",
        );
      if (result.jobs.length > 1000)
        throw new IngestionError(
          413,
          "INTERACTIVE_LIMIT",
          "This board exceeds the 1,000-job interactive import limit.",
        );
      const policy = createAdmissionPolicy(await loadConfiguration(pool));
      const unique = new Map(
        result.jobs.map((job) => [job.external_job_id, job]),
      );
      const stored = await pool.query(
        "select external_job_id from public.jobs where board_id=$1 and external_job_id=any($2::text[])",
        [board.id, [...unique.keys()]],
      );
      const existing = new Set(stored.rows.map((row) => row.external_job_id));
      const output: ImportForecast = {
        enabledRoles: policy.enabledCount,
        complete: result.snapshot_complete,
        counts: {
          admit: 0,
          existing: 0,
          review: 0,
          roleMismatch: 0,
          unknownDate: 0,
          outsideWindow: 0,
        },
        examples: {},
      };
      const now = Date.now();
      const baseline = !(
        await pool.query(
          "select exists(select 1 from public.sync_runs where board_id=$1 and status in ('completed','partial')) or exists(select 1 from public.jobs where board_id=$1) seen",
          [board.id],
        )
      ).rows[0].seen;
      for (const [id, job] of unique) {
        const reason: ImportDecision = existing.has(id)
          ? "existing"
          : policy.decide(job, board.company_name, now, { baseline });
        output.counts[reason]++;
        const examples = (output.examples[reason] ??= []);
        if (examples.length < 3) examples.push(job.title);
      }
      if ((await authorize(request)).id !== actor.id)
        throw new IngestionError(
          403,
          "SESSION_CHANGED",
          "Administrator session changed.",
        );
      extractionEligible(await boards.get(board.id), version);
      return Response.json(output);
    }
    const { context, rejected } = await runs.start(board, actor.id);
    if (rejected) return respond(await runs.get(context.id));
    let summary: ExtractionSummary | null = null,
      skipped = 0;
    try {
      extractionEligible(board, live ? version : entry!.version);
      const { snapshot } = await rules.configuration(),
        normalizer = new Normalizer(snapshot);
      if (
        entry &&
        (!entry.normalizedVersion ||
          entry.normalizedVersion !== version ||
          entry.normalizedVersion !== normalizer.version)
      )
        throw new IngestionError(
          409,
          "NORMALIZATION_CHANGED",
          "Normalize this private preview again using the current rules before importing.",
        );
      let originals: NormalizationInput[];
      if (entry) {
        summary = entry.summary;
        originals = entry.jobs;
        skipped =
          Math.max(
            0,
            (summary.received ?? summary.extracted) -
              (summary.excluded_records ?? 0),
          ) - originals.length;
      } else {
        const extracted = await fetchBoardJobs(
          boards,
          board,
          actor.id,
          fetcher,
          true,
        );
        summary = extracted;
        originals = extracted.jobs;
        skipped = extracted.skipped;
      }
      const current = await authorize(request);
      if (current.id !== actor.id)
        throw new IngestionError(
          403,
          "SESSION_CHANGED",
          "The administrator session changed.",
        );
      extractionEligible(await boards.get(board.id), board.version);
      if ((await rules.configuration()).snapshot.version !== snapshot.version)
        throw new IngestionError(
          409,
          "NORMALIZATION_CHANGED",
          "Normalization rules changed during the import. Retry with current rules.",
        );
      await runs.metadata(context, {
        source_records_received: summary.received,
        extracted_records: originals.length,
        normalization_version: normalizer.version,
        snapshot_complete:
          summary.snapshot_complete && originals.length === summary.extracted,
        duplicate_source_records: summary.duplicate_source_records ?? 0,
        excluded_records: summary.excluded_records ?? 0,
        warnings: [
          ...summary.warnings,
          ...(entry && originals.length < summary.extracted
            ? [
                "Only the bounded normalized preview was imported. Use Import Jobs for the full board.",
              ]
            : []),
        ],
      });
      if (summary.status === "failed")
        return await respond(
          await runs.finish(
            context,
            "failed",
            summary.error ?? {
              code: "SOURCE_FAILED",
              message: "Extraction failed. Existing jobs were preserved.",
            },
            skipped,
          ),
        );
      // The interactive request is bounded separately from the offline repository benchmark.
      if (originals.length > 1000)
        throw new IngestionError(
          422,
          "INTERACTIVE_LIMIT",
          "This board exceeds the 1,000-job interactive import limit. No jobs were written. Background ingestion is a future phase.",
        );
      await jobs.ingestJobs(context, originals, normalizer, async () => {
        const current = await authorize(request);
        if (current.id !== actor.id)
          throw new IngestionError(
            403,
            "SESSION_CHANGED",
            "The administrator session changed.",
          );
      });
      return await respond(
        await runs.finish(
          context,
          entry && originals.length < summary.extracted
            ? "partial"
            : summary.status,
          summary.error ?? undefined,
          skipped,
        ),
      );
    } catch (error) {
      const safe = error as { code?: string; message?: string };
      const known =
        error instanceof IngestionError ||
        error instanceof AtsError ||
        error instanceof AccessError;
      const result = await runs.finish(
        context,
        summary?.status ?? "failed",
        {
          code: known ? (safe.code ?? "ACCESS_CHANGED") : "INGESTION_FAILED",
          message: known
            ? (safe.message ?? "Access changed during import.")
            : "Import stopped safely. Review the result and retry; committed records are preserved.",
        },
        skipped,
      );
      // A revoked session must not receive a data-bearing response.
      await authorize(request);
      return respond(result);
    }
  };
}
