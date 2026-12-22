import type { Pool } from "pg";
import {
  AtsError,
  boardConfig,
  validateBoard,
  providers,
  type Provider,
} from "../../src/shared/ats.ts";
import { inspectEmployerPage } from "./career-discovery.ts";
import { readJson } from "../input.ts";
import { createAudit } from "../security.ts";
import { createBoardRepository, boardId } from "./repository.ts";
import { detectHtmlPage, testConnection, type AtsFetch } from "./tester.ts";
import { ProviderError } from "./http.ts";
import { JsonApiConfigError } from "../../src/shared/json-api.ts";
import { connectionReceipts } from "./receipt.ts";
import { createExtractionService } from "./extraction/service.ts";
import { temporaryExtractions } from "../normalization/temporary.ts";
import {
  createMethodUpload,
  parseMethodFile,
  requireTemplate,
  templateWorkbook,
} from "../imports/method-upload.ts";
import { methodUploadLimits } from "../../src/shared/method-templates.ts";
export function createBoardServices(
  pool: Pool,
  authorize: (request: Request) => Promise<{ id: string }>,
  secret: string,
  fetcher?: AtsFetch,
) {
  const repository = createBoardRepository(pool),
    extract = createExtractionService(
      pool,
      repository,
      fetcher,
      temporaryExtractions(secret),
    ),
    receipts = connectionReceipts(secret),
    methodUpload = createMethodUpload(pool, secret, fetcher),
    audit = createAudit(pool);
  async function fileBytes(request: Request) {
    const maximum = methodUploadLimits.maxBytes;
    if (Number(request.headers.get("content-length")) > maximum)
      throw new AtsError(
        413,
        "FILE_TOO_LARGE",
        "The file is larger than 2 MB. Split it into smaller files.",
      );
    const reader = request.body?.getReader();
    if (!reader) throw new AtsError(400, "EMPTY_FILE", "Choose a file.");
    const chunks: Uint8Array[] = [];
    let length = 0;
    while (true) {
      const value = await reader.read();
      if (value.done) break;
      length += value.value.byteLength;
      if (length > maximum) {
        await reader.cancel();
        throw new AtsError(
          413,
          "FILE_TOO_LARGE",
          "The file is larger than 2 MB. Split it into smaller files.",
        );
      }
      chunks.push(value.value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return bytes;
  }
  async function input(request: Request) {
    const raw = await readJson(request);
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
      throw new AtsError(
        400,
        "INVALID_INPUT",
        "Submit board configuration data.",
      );
    return raw as Record<string, unknown>;
  }
  return async function boardApi(
    request: Request,
    path: string,
  ): Promise<Response> {
    const actor = await authorize(request);
    const extraction = /^\/api\/admin\/boards\/([^/]+)\/extract$/.exec(path);
    if (extraction) {
      if (request.method !== "POST")
        return Response.json(
          { error: "Method not allowed" },
          { status: 405, headers: { Allow: "POST" } },
        );
      boardId(extraction[1]);
      const raw = await input(request);
      if (
        new URL(request.url).search ||
        Object.keys(raw).length !== 1 ||
        !Number.isSafeInteger(raw.expected_version)
      )
        throw new AtsError(
          400,
          "INVALID_INPUT",
          "Submit only the current board version.",
        );
      return extract(extraction[1], actor.id, raw.expected_version, () =>
        authorize(request),
      );
    }
    if (path === "/api/admin/ats/discover" && request.method === "POST") {
      const raw = await input(request);
      boardId(String(raw.company_id));
      if (
        typeof raw.url !== "string" ||
        raw.url.length > 2048 ||
        typeof raw.provider !== "string" ||
        !Object.hasOwn(providers, raw.provider)
      )
        throw new AtsError(
          400,
          "INVALID_INPUT",
          "Choose a company, career page and ATS provider.",
        );
      const company = (
        await pool.query(
          "select website_domain,careers_url from public.companies where id=$1",
          [raw.company_id],
        )
      ).rows[0];
      if (!company) throw new AtsError(404, "NOT_FOUND", "Company not found.");
      const hosts = [company.website_domain.replace(/^www\./, "")];
      if (company.careers_url)
        hosts.push(new URL(company.careers_url).hostname);
      const result = await repository.withTestLimit(actor.id, () =>
        inspectEmployerPage(raw.url as string, hosts, raw.provider as Provider),
      );
      await authorize(request);
      return Response.json(result);
    }
    // Add companies by method: template downloads, file reading, checks and adding.
    const method =
      /^\/api\/admin\/ats\/methods\/([a-z]+)\/(template\.xlsx|sample\.xlsx|upload|check|add)$/.exec(
        path,
      );
    if (method) {
      const template = requireTemplate(method[1]),
        action = method[2];
      if (action.endsWith(".xlsx")) {
        if (request.method !== "GET")
          return Response.json(
            { error: "Method not allowed" },
            { status: 405, headers: { Allow: "GET" } },
          );
        const sample = action === "sample.xlsx";
        return new Response(templateWorkbook(template, sample), {
          headers: {
            "Content-Type":
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "Content-Disposition": `attachment; filename="${template.provider}-${sample ? "sample" : "template"}.xlsx"`,
            "Cache-Control": "no-store",
          },
        });
      }
      if (request.method !== "POST")
        return Response.json(
          { error: "Method not allowed" },
          { status: 405, headers: { Allow: "POST" } },
        );
      if (action === "upload") {
        let filename = "";
        try {
          filename = decodeURIComponent(
            request.headers.get("x-filename") ?? "",
          );
        } catch {
          throw new AtsError(400, "INVALID_FILE", "Choose an Excel file.");
        }
        return Response.json(
          parseMethodFile(template, await fileBytes(request), filename),
        );
      }
      if (action === "check")
        return Response.json({
          rows: await methodUpload.check(
            actor.id,
            template.provider,
            await input(request),
          ),
        });
      const rows = await methodUpload.add(
        actor.id,
        template.provider,
        await input(request),
      );
      await authorize(request);
      await audit(
        "ats.companies_added",
        rows.some((row) => row.status === "failed") ? "failure" : "success",
        actor.id,
      );
      return Response.json({ rows });
    }
    // HTML page (custom): read one careers page and suggest settings.
    if (path === "/api/admin/ats/html-detect" && request.method === "POST") {
      const raw = await input(request);
      if (Object.keys(raw).some((key) => key !== "url"))
        throw new AtsError(400, "PROTECTED_FIELDS", "Send only the page URL.");
      let detected;
      try {
        detected = await repository.withTestLimit(actor.id, () =>
          detectHtmlPage(raw.url, fetcher),
        );
      } catch (error) {
        if (error instanceof JsonApiConfigError)
          throw new AtsError(400, "INVALID_HTML_PAGE", error.message);
        if (error instanceof ProviderError)
          throw new AtsError(422, error.code, error.message);
        throw error;
      }
      await authorize(request);
      return Response.json(detected);
    }
    if (path === "/api/admin/ats/test" && request.method === "POST") {
      const raw = await input(request);
      if (
        Object.keys(raw).some(
          (key) =>
            ![
              "provider",
              "board_identifier",
              "api_region",
              "source_config",
            ].includes(key),
        )
      )
        throw new AtsError(
          400,
          "PROTECTED_FIELDS",
          "Only a supported provider, identifier and region may be submitted. The server generates the API endpoint.",
        );
      const config = boardConfig(raw),
        result = await repository.withTestLimit(actor.id, () =>
          testConnection(config, fetcher),
        );
      await authorize(request);
      await audit(
        "ats.connection_preview",
        result.status === "connected" ? "success" : "failure",
        actor.id,
      );
      return Response.json({
        result,
        verification_receipt: receipts.issue(actor.id, config, result),
      });
    }
    if (path === "/api/admin/boards") {
      if (request.method === "GET")
        return Response.json(
          await repository.list(new URL(request.url).searchParams),
        );
      if (request.method === "POST") {
        const raw = await input(request),
          { verification_receipt, ...fields } = raw,
          parsed = validateBoard(fields);
        const config = boardConfig(parsed.data),
          verification = receipts.read(verification_receipt, actor.id, config);
        const board = await repository.write(
          actor.id,
          parsed.data,
          undefined,
          undefined,
          verification,
        );
        return Response.json(board, {
          status: 201,
          headers: { Location: `/api/admin/boards/${board.id}` },
        });
      }
      return Response.json(
        { error: "Method not allowed" },
        { status: 405, headers: { Allow: "GET, POST" } },
      );
    }
    const match = /^\/api\/admin\/boards\/([^/]+)(\/test)?$/.exec(path);
    if (match) {
      boardId(match[1]);
      if (match[2] && request.method === "POST") {
        const raw = await input(request);
        if (Object.keys(raw).some((key) => key !== "expected_version"))
          throw new AtsError(
            400,
            "PROTECTED_FIELDS",
            "Tests use only the saved board configuration.",
          );
        const current = await repository.get(match[1]);
        if (raw.expected_version !== current.version)
          throw new AtsError(
            409,
            "STALE_VERSION",
            "Reload the board before testing its current configuration.",
          );
        const result = await repository.withTestLimit(actor.id, () =>
          testConnection(current, fetcher),
        );
        await authorize(request);
        const board = await repository.write(
          actor.id,
          {},
          current.id,
          current.version,
          result,
        );
        return Response.json({ board, result });
      }
      if (!match[2] && request.method === "GET")
        return Response.json(await repository.get(match[1]));
      if (!match[2] && request.method === "PATCH") {
        const parsed = validateBoard(await input(request), true);
        if (parsed.data.company_id !== undefined)
          throw new AtsError(
            400,
            "PROTECTED_FIELDS",
            "A board cannot be moved to another company. Review its existing assignment.",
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
        { status: 405, headers: { Allow: match[2] ? "POST" : "GET, PATCH" } },
      );
    }
    return Response.json({ error: "Unknown ATS API route" }, { status: 404 });
  };
}
