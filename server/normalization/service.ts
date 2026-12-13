import type { Pool } from "pg";
import { readJson } from "../input.ts";
import {
  NormalizationError,
  type NormalizationInput,
  type NormalizationRule,
} from "../../src/shared/normalization.ts";
import { createNormalizationRepository } from "./repository.ts";
import { Normalizer, publicBatch } from "./engine.ts";
import { GEO_DATASET } from "./locations.ts";
import { RuleEngine, validateRule } from "./rules.ts";
import { temporaryExtractions } from "./temporary.ts";
import { createBoardRepository } from "../ats/repository.ts";
import { extractionEligible } from "../ats/extraction/service.ts";
export function playgroundInput(raw: unknown): NormalizationInput {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw new NormalizationError(
      400,
      "INVALID_INPUT",
      "Submit a playground input object.",
    );
  const data = raw as Record<string, unknown>,
    allowed = [
      "title",
      "location_raw",
      "department",
      "employment_type_raw",
      "workplace_type_raw",
      "description_html",
      "salary_raw",
      "source_published_at",
      "source_updated_at",
      "extracted_at",
      "source_job_url",
      "apply_url",
    ];
  if (Object.keys(data).some((key) => !allowed.includes(key)))
    throw new NormalizationError(
      400,
      "PROTECTED_FIELDS",
      "Playground samples cannot supply private source data or real job identity.",
    );
  for (const [key, value] of Object.entries(data))
    if (
      value !== null &&
      (typeof value !== "string" ||
        value.length >
          (key === "description_html" ? 60000 : key === "title" ? 400 : 2048) ||
        /\u0000/.test(value))
    )
      throw new NormalizationError(
        400,
        "INVALID_INPUT",
        "Check field types and size limits.",
      );
  if (typeof data.title !== "string" || !data.title.trim())
    throw new NormalizationError(
      400,
      "INVALID_TITLE",
      "Enter an original job title.",
    );
  const { department, ...input } = data;
  return {
    ...input,
    source_departments:
      typeof department === "string" && department
        ? [{ name: department }]
        : null,
  } as NormalizationInput;
}
export function createNormalizationService(
  pool: Pool,
  authorize: (request: Request) => Promise<{ id: string }>,
  secret: string,
) {
  const repository = createNormalizationRepository(pool),
    previews = temporaryExtractions(secret),
    boards = createBoardRepository(pool);
  async function body(request: Request) {
    const value = await readJson(request);
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw new NormalizationError(
        400,
        "INVALID_INPUT",
        "Submit a JSON object.",
      );
    return value as Record<string, unknown>;
  }
  async function limit(actor: string) {
    const now = Date.now(),
      result = await pool.query(
        'insert into directapply_auth."rateLimit"(key,count,"lastRequest") values($1,1,$2) on conflict(key) do update set count=case when directapply_auth."rateLimit"."lastRequest"<$2-60000 then 1 else directapply_auth."rateLimit".count+1 end,"lastRequest"=case when directapply_auth."rateLimit"."lastRequest"<$2-60000 then $2 else directapply_auth."rateLimit"."lastRequest" end returning count',
        ["normalization:" + actor, now],
      );
    if (result.rows[0].count > 30)
      throw new NormalizationError(
        429,
        "NORMALIZATION_RATE_LIMIT",
        "Too many normalization requests. Wait one minute.",
      );
  }
  return async (request: Request, path: string) => {
    const actor = await authorize(request);
    if (new URL(request.url).search)
      throw new NormalizationError(
        400,
        "INVALID_QUERY",
        "This API does not accept query parameters.",
      );
    if (
      path === "/api/admin/normalization/configuration" &&
      request.method === "GET"
    )
      return Response.json({
        ...(await repository.configuration()),
        geography: GEO_DATASET,
      });
    const version = /^\/api\/admin\/normalization\/versions\/(\d+)$/.exec(path);
    if (version && request.method === "GET")
      return Response.json(await repository.version(Number(version[1])));
    const edit =
      /^\/api\/admin\/normalization\/(categories|roles|rules)(?:\/([a-z0-9-]{1,80}))?$/.exec(
        path,
      );
    if (edit && edit[2] !== "test") {
      if (
        (!edit[2] && request.method !== "POST") ||
        (edit[2] && request.method !== "PATCH")
      )
        return Response.json({ error: "Method not allowed" }, { status: 405 });
      await limit(actor.id);
      return Response.json(
        await repository.write(
          edit[1] as "categories" | "roles" | "rules",
          await body(request),
          actor.id,
          edit[2],
        ),
        { status: edit[2] ? 200 : 201 },
      );
    }
    if (request.method !== "POST")
      return Response.json({ error: "Method not allowed" }, { status: 405 });
    await limit(actor.id);
    const raw = await body(request);
    if (path === "/api/admin/normalization/rules/test") {
      if (
        Object.keys(raw).some(
          (key) => !["rule", "input", "expected_version"].includes(key),
        ) ||
        typeof raw.input !== "string" ||
        raw.input.length > 4000 ||
        !raw.rule ||
        typeof raw.rule !== "object" ||
        Array.isArray(raw.rule)
      )
        throw new NormalizationError(
          400,
          "INVALID_INPUT",
          "Supply a rule and bounded test text.",
        );
      const { snapshot } = await repository.configuration();
      if (raw.expected_version !== snapshot.version)
        throw new NormalizationError(
          409,
          "STALE_VERSION",
          "Reload configuration before testing this rule.",
        );
      const rule = raw.rule as NormalizationRule;
      validateRule(rule, snapshot);
      const engine = new RuleEngine({ ...snapshot, rules: [rule] });
      return Response.json({
        matched: engine.matches(rule.category, raw.input).length > 0,
        output: rule.normalized_output,
        version: snapshot.version,
      });
    }
    if (path === "/api/admin/normalization/playground") {
      if (Object.keys(raw).some((key) => !["input", "version"].includes(key)))
        throw new NormalizationError(
          400,
          "INVALID_INPUT",
          "Supply only sample input and optional version.",
        );
      const snapshot =
        raw.version === undefined
          ? (await repository.configuration()).snapshot
          : await repository.version(Number(raw.version));
      const input = playgroundInput(raw.input),
        result = publicBatch(
          new Normalizer(snapshot).normalizeJobs([input], {
            mode: "playground",
          }),
        );
      await authorize(request);
      return Response.json(result);
    }
    const extraction =
      /^\/api\/admin\/normalization\/extractions\/([0-9a-f-]{36})$/.exec(path);
    if (extraction) {
      if (Object.keys(raw).length)
        throw new NormalizationError(
          400,
          "PROTECTED_FIELDS",
          "Normalization uses the original private temporary extraction; do not submit job records.",
        );
      const entry = previews.read(extraction[1], actor.id);
      extractionEligible(await boards.get(entry.board), entry.version);
      const { snapshot } = await repository.configuration();
      const normalized = publicBatch(
        new Normalizer(snapshot).normalizeJobs(entry.jobs, { maxJobs: 100 }),
      );
      await authorize(request);
      extractionEligible(await boards.get(entry.board), entry.version);
      // A bounded projection is always explicit. Normalization cannot upgrade extraction completeness.
      entry.normalizedVersion = normalized.version;
      return Response.json({
        ...normalized,
        expires_at: new Date(entry.expires).toISOString(),
        extraction_status: entry.summary.status,
        snapshot_complete: entry.summary.snapshot_complete,
        source_extracted: entry.summary.extracted,
        preview_count: entry.jobs.length,
      });
    }
    return Response.json(
      { error: "Unknown normalization route" },
      { status: 404 },
    );
  };
}
