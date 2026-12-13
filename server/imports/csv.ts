import { parse } from "csv-parse/sync";
import {
  CompanyError,
  validateCompany,
  websiteDomain,
} from "../../src/shared/companies.ts";
import {
  atsProviderIds,
  atsRegionIds,
  boardConfig,
  detectBoard,
  officialBoardUrl,
  apiEndpoint,
  type BoardConfig,
} from "../../src/shared/ats.ts";
import type { AdminConfiguration } from "../../src/shared/admin.ts";
import { importFields, type ImportField } from "../../src/shared/imports.ts";
export function parseCompanyCsv(
  bytes: Uint8Array,
  filename: string,
  mime: string,
  config: AdminConfiguration,
) {
  if (
    !/\.csv$/i.test(filename) ||
    filename.length > 200 ||
    /[\u0000-\u001f\\/]/.test(filename) ||
    ![
      "",
      "text/csv",
      "application/csv",
      "text/plain",
      "application/vnd.ms-excel",
    ].includes(mime.split(";")[0].toLowerCase())
  )
    throw new CompanyError(400, "INVALID_CSV_FILE", "Upload a CSV file.");
  if (bytes.byteLength > config.csv_max_bytes)
    throw new CompanyError(
      413,
      "CSV_TOO_LARGE",
      "The CSV exceeds the configured file size.",
    );
  let data: string[][];
  try {
    const source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    data = parse(source, {
      bom: true,
      skip_empty_lines: true,
      max_record_size: 262144,
      relax_column_count: false,
      trim: true,
    }) as string[][];
  } catch {
    throw new CompanyError(
      400,
      "MALFORMED_CSV",
      "Use UTF-8 CSV with consistent columns and properly quoted values.",
    );
  }
  if (data.length < 2)
    throw new CompanyError(
      400,
      "EMPTY_CSV",
      "The file needs a header and at least one data row.",
    );
  const headers = data[0].map((h) => h.trim());
  if (
    headers.length > 60 ||
    headers.some((h) => !h || h.length > 100 || /[\u0000-\u001f]/.test(h)) ||
    new Set(headers.map((h) => h.toLowerCase())).size !== headers.length
  )
    throw new CompanyError(
      400,
      "INVALID_HEADERS",
      "Use distinct nonempty column headers (maximum 60).",
    );
  if (data.length - 1 > config.csv_max_rows)
    throw new CompanyError(
      413,
      "CSV_TOO_MANY_ROWS",
      "The CSV exceeds the configured row limit.",
    );
  return {
    headers,
    rows: data
      .slice(1)
      .map((values) =>
        Object.fromEntries(
          headers.map((header, index) => [header, values[index]]),
        ),
      ),
  };
}
export type ValidatedImport = {
  company: Record<string, any>;
  board:
    | (BoardConfig & { board_name: string; board_url: string; api_url: string })
    | null;
  domain: string;
  board_key: string | null;
  warnings: string[];
};
export function validateImportRow(
  source: Record<string, string>,
  mapping: Record<string, string>,
  _minimumInterval: number,
): ValidatedImport {
  const row = Object.fromEntries(
      importFields.map((field) => [
        field,
        (source[mapping[field]] ?? "").trim(),
      ]),
    ) as Record<ImportField, string>,
    raw: Record<string, string> = {
      name: row.company_name,
      website_url: row.website_url,
    };
  for (const field of [
    "careers_url",
    "industry",
    "company_size",
    "headquarters_city",
    "headquarters_country",
    "linkedin_url",
    "logo_url",
    "description",
    "internal_notes",
  ] as const)
    if (row[field]) raw[field] = row[field];
  const validated = validateCompany(raw);
  if (Object.keys(validated.fields).length)
    throw new CompanyError(
      400,
      "INVALID_COMPANY",
      Object.entries(validated.fields)
        .map(([key, error]) => key + ": " + error)
        .join(" ")
        .slice(0, 1000),
    );
  let board: ValidatedImport["board"] = null;
  const warnings: string[] = [];
  const url = row.ats_board_url || row.careers_url;
  let detected: BoardConfig | undefined;
  if (url) {
    const d = detectBoard(url);
    if (d.status === "invalid")
      throw new CompanyError(400, "INVALID_ATS", d.message);
    if (d.status === "supported") detected = d.config;
    else if (row.ats_board_url)
      warnings.push("Unsupported career URL; no ATS identifier was guessed.");
  }
  if (
    row.ats_provider &&
    ![...atsProviderIds, "unknown"].includes(row.ats_provider.toLowerCase())
  )
    throw new CompanyError(
      400,
      "UNSUPPORTED_PROVIDER",
      "Use a supported ATS provider or unknown.",
    );
  if (
    (row.ats_provider && row.ats_provider.toLowerCase() !== "unknown") ||
    row.ats_board_identifier
  ) {
    const provider = row.ats_provider.toLowerCase() || detected?.provider;
    const rawIdentifier = row.ats_board_identifier
      ? provider === "ashby"
        ? row.ats_board_identifier.replace(/%20/gi, " ")
        : row.ats_board_identifier
      : detected?.board_identifier;
    const manual = boardConfig({
      provider,
      board_identifier: rawIdentifier,
      api_region:
        row.ats_region.toLowerCase() || detected?.api_region || "global",
    });
    if (
      detected &&
      (manual.provider !== detected.provider ||
        manual.board_identifier.toLowerCase() !==
          detected.board_identifier.toLowerCase() ||
        manual.api_region !== detected.api_region)
    )
      throw new CompanyError(
        400,
        "ATS_CONFLICT",
        "Manual ATS fields conflict with the detected URL.",
      );
    detected = manual;
  }
  if (
    row.ats_region &&
    !atsRegionIds.includes(
      row.ats_region.toLowerCase() as (typeof atsRegionIds)[number],
    )
  )
    throw new CompanyError(400, "INVALID_REGION", "Use global, eu, na or au.");
  if (detected) {
    if (row.ats_region && row.ats_region.toLowerCase() !== detected.api_region)
      throw new CompanyError(
        400,
        "ATS_CONFLICT",
        "The region conflicts with the detected ATS URL.",
      );
    if (row.board_name.length > 200)
      throw new CompanyError(
        400,
        "INVALID_BOARD_NAME",
        "Board names may contain at most 200 characters.",
      );
    board = {
      ...detected,
      board_name:
        row.board_name || (row.company_name + " careers").slice(0, 200),
      board_url: officialBoardUrl(detected),
      api_url: apiEndpoint(detected),
    };
  }
  return {
    company: validated.data,
    board,
    domain: websiteDomain(String(validated.data.website_url)),
    board_key: board
      ? [
          board.provider,
          board.api_region,
          board.board_identifier.toLowerCase(),
        ].join(":")
      : null,
    warnings,
  };
}
export function csvExport(headers: string[], rows: unknown[][]) {
  const cell = (value: unknown) => {
    let text =
      value == null
        ? ""
        : value instanceof Date
          ? value.toISOString()
          : typeof value === "object"
            ? JSON.stringify(value)
            : String(value);
    if (/^[\s\u0000-\u001f]*[=+\-@]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  return (
    "\ufeff" +
    [headers, ...rows].map((row) => row.map(cell).join(",")).join("\r\n") +
    "\r\n"
  );
}
export function companyTemplate() {
  return csvExport(
    [...importFields],
    [
      [
        "Example Software",
        "https://example.com",
        "https://jobs.example.com",
        "",
        "",
        "",
        "",
        "",
        "Technology",
        "11-50",
        "London",
        "United Kingdom",
        "",
        "",
        "Fictional sample company",
        "Sample only; replace before import",
        "false",
        "360",
      ],
    ],
  );
}
