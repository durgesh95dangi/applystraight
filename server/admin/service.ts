import type { Pool } from "pg";
import { CompanyError } from "../../src/shared/companies.ts";
import { recordInput, requireUuid } from "../../src/shared/admin.ts";
import { readJson } from "../input.ts";
import { createImportRepository } from "../imports/repository.ts";
import { companyTemplate } from "../imports/csv.ts";
import { createMonitoringRepository } from "../monitoring/repository.ts";
import { createAdministration } from "./repository.ts";
import { saveTrialDays, trialDaysSetting } from "../customer/trial-days.ts";
function csv(body: string, name: string) {
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="' + name + '"',
      "X-Content-Type-Options": "nosniff",
    },
  });
}
async function bytes(request: Request, maximum: number) {
  if (Number(request.headers.get("content-length")) > maximum)
    throw new CompanyError(
      413,
      "CSV_TOO_LARGE",
      "CSV exceeds the configured file size.",
    );
  const reader = request.body?.getReader();
  if (!reader) throw new CompanyError(400, "EMPTY_FILE", "Choose a CSV file.");
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const value = await reader.read();
      if (value.done) break;
      length += value.value.byteLength;
      if (length > maximum) {
        await reader.cancel();
        throw new CompanyError(
          413,
          "CSV_TOO_LARGE",
          "CSV exceeds the configured file size.",
        );
      }
      chunks.push(value.value);
    }
  } finally {
    reader.releaseLock();
  }
  const output = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
}
export function createAdministrationService(
  pool: Pool,
  authorize: (request: Request) => Promise<{ id: string }>,
) {
  const imports = createImportRepository(pool),
    monitoring = createMonitoringRepository(pool),
    administration = createAdministration(pool);
  return async (request: Request, path: string) => {
    const actor = await authorize(request),
      url = new URL(request.url),
      method = request.method;
    if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
      const rate = (
        await pool.query(
          'insert into directapply_auth."rateLimit"(key,count,"lastRequest") values($1,1,$2) on conflict(key) do update set count=case when directapply_auth."rateLimit"."lastRequest"<$2-60000 then 1 else directapply_auth."rateLimit".count+1 end,"lastRequest"=case when directapply_auth."rateLimit"."lastRequest"<$2-60000 then $2 else directapply_auth."rateLimit"."lastRequest" end returning count',
          ["administration:" + actor.id, Date.now()],
        )
      ).rows[0];
      if (rate.count > 30)
        throw new CompanyError(
          429,
          "RATE_LIMIT",
          "Wait one minute before another administrative operation.",
        );
    }
    if (path === "/api/admin/company-imports/template" && method === "GET")
      return csv(companyTemplate(), "company-import-template.csv");
    if (path === "/api/admin/company-imports") {
      if (method === "GET")
        return Response.json(await imports.history(url.searchParams));
      if (method === "POST") {
        let filename: string;
        try {
          filename = decodeURIComponent(
            request.headers.get("x-filename") ?? "",
          );
        } catch {
          throw new CompanyError(
            400,
            "INVALID_FILENAME",
            "Choose a CSV filename.",
          );
        }
        const config = await imports.configuration();
        const id = await imports.upload(
          actor.id,
          await bytes(request, config.csv_max_bytes),
          filename,
          request.headers.get("content-type") ?? "",
        );
        return Response.json({ id }, { status: 201 });
      }
    }
    const batch =
      /^\/api\/admin\/company-imports\/([^/]+)(?:\/(validate|confirm|exclude|cancel|retry|retry-connections|export))?$/.exec(
        path,
      );
    if (batch) {
      requireUuid(batch[1]);
      if (method === "GET" && !batch[2])
        return Response.json(await imports.get(batch[1], url.searchParams));
      if (method === "GET" && batch[2] === "export")
        return csv(
          await imports.exportRows(
            batch[1],
            url.searchParams.get("invalid") === "true",
          ),
          "company-import-results.csv",
        );
      if (method === "POST") {
        const input = recordInput(
          await readJson(request),
          batch[2] === "validate"
            ? ["mapping"]
            : batch[2] === "confirm"
              ? ["preferences", "version"]
              : batch[2] === "exclude"
                ? ["row_ids", "excluded"]
                : [],
        );
        if (batch[2] === "validate")
          await imports.map(actor.id, batch[1], input.mapping);
        else if (batch[2] === "confirm")
          await imports.confirm(
            actor.id,
            batch[1],
            input.preferences,
            input.version,
          );
        else {
          if (
            batch[2] === "exclude" &&
            (!Array.isArray(input.row_ids) ||
              input.row_ids.some((id) => typeof id !== "string") ||
              typeof input.excluded !== "boolean")
          )
            throw new CompanyError(
              400,
              "INVALID_ROWS",
              "Choose rows and an exclusion value.",
            );
          await imports.action(
            actor.id,
            batch[1],
            batch[2] ?? "",
            input.row_ids as string[] | undefined,
            input.excluded as boolean | undefined,
          );
        }
        return Response.json({ accepted: true }, { status: 202 });
      }
    }
    if (path === "/api/admin/companies/bulk" && method === "POST")
      return Response.json(
        await administration.bulk(actor.id, await readJson(request)),
      );
    if (path === "/api/admin/monitoring" && method === "GET")
      return Response.json(await monitoring.overview(url.searchParams));
    if (path === "/api/admin/monitoring/refresh" && method === "POST") {
      recordInput(await readJson(request), []);
      await monitoring.sample();
      return Response.json({ sampled: true });
    }
    if (path === "/api/admin/monitoring/alerts" && method === "GET")
      return Response.json(await monitoring.listAlerts(url.searchParams));
    const alert = /^\/api\/admin\/monitoring\/alerts\/([^/]+)$/.exec(path);
    if (alert && method === "POST") {
      const input = recordInput(await readJson(request), [
        "action",
        "note",
        "version",
      ]);
      await monitoring.alertAction(
        actor.id,
        alert[1],
        String(input.action),
        input.note,
        input.version,
      );
      return Response.json({ saved: true });
    }
    if (path === "/api/admin/users" && method === "GET")
      return Response.json(await administration.users(url.searchParams));
    const user = /^\/api\/admin\/users\/([^/]+)(?:\/actions)?$/.exec(path);
    if (user) {
      if (method === "GET")
        return Response.json(await administration.user(user[1]));
      if (method === "POST" && path.endsWith("/actions")) {
        await administration.userAction(
          actor.id,
          user[1],
          await readJson(request),
        );
        return Response.json({ saved: true });
      }
    }
    if (path === "/api/admin/audit-logs" && method === "GET")
      return Response.json(await administration.audit(url.searchParams));
    if (path === "/api/admin/settings") {
      if (method === "GET")
        return Response.json(await administration.settings());
      if (method === "PATCH")
        return Response.json(
          await administration.saveSettings(actor.id, await readJson(request)),
        );
    }
    if (path === "/api/admin/free-trial") {
      if (method === "GET") return Response.json(await trialDaysSetting(pool));
      if (method === "PATCH")
        return Response.json(
          await saveTrialDays(pool, actor.id, await readJson(request)),
        );
    }
    const exported =
      /^\/api\/admin\/exports\/(companies|boards|synchronization|quality)$/.exec(
        path,
      );
    if (exported && method === "GET") {
      const ids = url.searchParams.getAll("id");
      return csv(
        await administration.exportData(actor.id, exported[1], ids),
        exported[1] + ".csv",
      );
    }
    return Response.json(
      { error: "Unknown administrative route" },
      { status: 404 },
    );
  };
}
