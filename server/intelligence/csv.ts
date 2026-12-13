import { parse } from "csv-parse/sync";
import type { Pool } from "pg";
import { CompanyError } from "../../src/shared/companies.ts";
import {
  intelligenceFields,
  intelligenceTables,
  type IntelligenceKind,
} from "../../src/shared/intelligence.ts";
import { csvExport } from "../imports/csv.ts";
import {
  transaction,
  writeRecord,
  bumpVersion,
  intelligenceAudit,
  invalid,
} from "./repository.ts";
export async function exportIntelligence(
  pool: Pool,
  kind: IntelligenceKind,
  template = false,
) {
  const headers = ["id", ...intelligenceFields[kind].map((f) => f.name)];
  const rows = template
    ? []
    : (
        await pool.query(
          `select * from public.${intelligenceTables[kind]} order by id limit 10000`,
        )
      ).rows;
  return csvExport(
    headers,
    rows.map((row) => headers.map((key) => row[key])),
  );
}
export function parseIntelligenceCsv(csv: unknown, kind: IntelligenceKind) {
  if (typeof csv !== "string" || Buffer.byteLength(csv) > 110000)
    invalid("Upload a UTF-8 CSV up to 110 KB per chunk.");
  let rows: string[][];
  try {
    rows = parse(csv, {
      bom: true,
      skip_empty_lines: true,
      trim: true,
      max_record_size: 20000,
    }) as string[][];
  } catch {
    invalid("Use valid CSV with consistent columns.");
  }
  if (rows.length < 2 || rows.length > 501)
    invalid("Import between 1 and 500 rows per chunk.");
  const headers = rows[0],
    allowed = ["id", ...intelligenceFields[kind].map((f) => f.name)];
  if (
    new Set(headers).size !== headers.length ||
    headers.some((h) => !allowed.includes(h))
  )
    invalid("Remove duplicate or unsupported column headers.");
  return rows.slice(1).map((cells, index) => {
    try {
      const data: Record<string, unknown> = {};
      for (const [i, key] of headers.entries()) {
        const value = cells[i];
        if (value === "") continue;
        const field = intelligenceFields[kind].find((f) => f.name === key);
        if (field?.type === "boolean") {
          if (!["true", "false"].includes(value))
            throw new Error("Boolean values must be true or false.");
          data[key] = value === "true";
        } else if (field?.type === "number") {
          if (!value.trim()) throw new Error("Enter a number.");
          data[key] = Number(value);
        } else if (field?.type === "json") data[key] = JSON.parse(value);
        else data[key] = value;
      }
      return { row: index + 2, data, error: null as string | null };
    } catch {
      return {
        row: index + 2,
        data: {},
        error: "Invalid typed value or JSON.",
      };
    }
  });
}
export async function importIntelligence(
  pool: Pool,
  kind: IntelligenceKind,
  csv: unknown,
  actor: string,
  version: unknown,
  preview: boolean,
) {
  if (!Number.isInteger(version))
    invalid("Supply the current configuration version.");
  const parsed = parseIntelligenceCsv(csv, kind);
  return transaction(
    pool,
    actor,
    async (db) => {
      await db.query("savepoint import_preview");
      const rows = [];
      let created = 0,
        updated = 0;
      for (const input of parsed) {
        await db.query("savepoint import_row");
        try {
          if (input.error) invalid(input.error);
          const existing = input.data.id
            ? (
                await db.query(
                  `select id from public.${intelligenceTables[kind]} where id=$1`,
                  [input.data.id],
                )
              ).rows[0]
            : undefined;
          const record = await writeRecord(
            db,
            kind,
            input.data,
            actor,
            existing?.id,
          );
          if (existing) updated++;
          else created++;
          rows.push({
            row: input.row,
            status: existing ? "update" : "create",
            record,
          });
          await db.query("release savepoint import_row");
        } catch (error) {
          await db.query("rollback to savepoint import_row");
          rows.push({
            row: input.row,
            status: "error",
            error:
              (error as { code?: string }).code === "23505"
                ? "Duplicate identity or association."
                : (error as { code?: string }).code === "23503"
                  ? "Unknown dependency."
                  : error instanceof CompanyError
                    ? error.message
                    : "Invalid or conflicting row.",
          });
        }
      }
      if (preview) await db.query("rollback to savepoint import_preview");
      else {
        if (created + updated)
          await bumpVersion(db, actor, kind === "relationships");
        await intelligenceAudit(db, actor, "taxonomy.import", kind, {
          created,
          updated,
          errors: rows.filter((r) => r.status === "error").length,
          rows: rows.map((r) => ({ row: r.row, status: r.status })),
        });
      }
      return {
        preview,
        created,
        updated,
        failed: rows.filter((r) => r.status === "error").length,
        rows,
      };
    },
    version,
  );
}
