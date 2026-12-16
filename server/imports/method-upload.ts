import type { Pool } from "pg";
import { parse } from "csv-parse/sync";
import {
  AtsError,
  boardConfig,
  detectBoard,
  officialBoardUrl,
  providers,
  validateBoard,
  type BoardConfig,
  type ConnectionResult,
} from "../../src/shared/ats.ts";
import {
  CompanyError,
  validateCompany,
  websiteDomain,
} from "../../src/shared/companies.ts";
import {
  matchColumn,
  methodColumns,
  methodRegions,
  methodTemplate,
  methodTemplates,
  methodUploadLimits,
  type MethodColumnKey,
  type MethodRowCheck,
  type MethodRowInput,
  type MethodRowResult,
  type MethodTemplate,
} from "../../src/shared/method-templates.ts";
import { createBoardRepository } from "../ats/repository.ts";
import { createCompanyRepository } from "../companies/repository.ts";
import { withProviderSlot } from "../ats/provider-slots.ts";
import { testConnection, type AtsFetch } from "../ats/tester.ts";
import { connectionReceipts } from "../ats/receipt.ts";
import { readXlsx, SpreadsheetError, writeXlsx } from "./xlsx.ts";

// "Add companies" for one fetch method: templates, file reading, checking
// (data rules, saved companies and boards, and a live request to the ATS) and
// adding the rows that passed. Nothing is saved until the admin presses Add.

export function requireTemplate(provider: unknown): MethodTemplate {
  const template =
    typeof provider === "string" ? methodTemplate(provider) : null;
  if (!template)
    throw new AtsError(
      400,
      "UNSUPPORTED_METHOD",
      "Choose a method that supports adding companies.",
    );
  return template;
}

const sheetSuffix = " companies";

export function templateWorkbook(template: MethodTemplate, sample: boolean) {
  const columns = methodColumns(template),
    regionColumn = columns.findIndex((column) => column.key === "region"),
    data = sample
      ? template.samples.map((row) =>
          columns.map((column) =>
            column.key === "region"
              ? (row.region ?? "")
              : column.key === "internal_notes"
                ? "Sample row. Checked live on 14 Dec 2026."
                : ((row as Record<string, string | undefined>)[column.key] ??
                  ""),
          ),
        )
      : [];
  return writeXlsx([
    {
      name: template.label + sheetSuffix,
      rows: [columns.map((column) => column.header), ...data],
      widths: columns.map((column) =>
        column.key === "board"
          ? 52
          : column.key === "region"
            ? 12
            : column.key === "internal_notes"
              ? 40
              : 28,
      ),
      required: columns.flatMap((column, i) => (column.required ? [i] : [])),
      lists:
        regionColumn >= 0
          ? { [regionColumn]: [...methodRegions(template.provider)] }
          : undefined,
    },
    {
      name: "How to fill",
      wrap: true,
      widths: [30, 12, 90],
      rows: [
        ["Column", "Required", "What to enter"],
        ...columns.map((column) => [
          column.header,
          column.required ? "Yes" : "No",
          column.help,
        ]),
        ["", "", ""],
        [
          "About this file",
          "",
          `This is the ${template.label} template. Upload it in Admin > Fetch Methods > Add companies with ${template.label} chosen. Keep the header row as it is and add one company per row (up to ${methodUploadLimits.maxRows}). Every row is checked and its board is tested live before anything is saved.`,
        ],
        ...(sample
          ? [["Sample rows", "", template.sampleNote]]
          : [
              [
                "Example",
                "",
                columns
                  .filter((column) => column.example)
                  .map((column) => column.header + ": " + column.example)
                  .join(" | "),
              ],
            ]),
      ],
    },
  ]);
}

export type ParsedMethodFile = {
  rows: { row_number: number; input: MethodRowInput }[];
  ignored_columns: string[];
  sheet: string | null;
};

export function parseMethodFile(
  template: MethodTemplate,
  bytes: Uint8Array,
  filename: string,
): ParsedMethodFile {
  if (filename.length > 200 || /[\u0000-\u001f\\/]/.test(filename))
    throw new CompanyError(400, "INVALID_FILE", "Choose an Excel file.");
  if (bytes.byteLength > methodUploadLimits.maxBytes)
    throw new CompanyError(
      413,
      "FILE_TOO_LARGE",
      "The file is larger than 2 MB. Split it into smaller files.",
    );
  let table: string[][],
    sheet: string | null = null;
  try {
    if (/\.xlsx$/i.test(filename)) {
      const read = readXlsx(
        bytes,
        (name) => name.toLowerCase().endsWith(sheetSuffix),
        methodUploadLimits.maxRows,
      );
      table = read.rows;
      sheet = read.sheet;
      const fileMethod = Object.values(methodTemplates).find(
        (other) =>
          other &&
          read.sheet.toLowerCase() ===
            (other.label + sheetSuffix).toLowerCase(),
      );
      if (fileMethod && fileMethod.provider !== template.provider)
        throw new CompanyError(
          400,
          "WRONG_TEMPLATE",
          `This is the ${fileMethod.label} template, but ${template.label} is chosen. Choose ${fileMethod.label}, or copy the rows into the ${template.label} template.`,
        );
    } else if (/\.csv$/i.test(filename)) {
      table = parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes), {
        bom: true,
        skip_empty_lines: false,
        relax_column_count: true,
        trim: true,
        max_record_size: 65536,
      }) as string[][];
    } else if (/\.xls$/i.test(filename))
      throw new CompanyError(
        400,
        "OLD_EXCEL",
        "This is an old .xls file. In Excel choose File > Save As > Excel Workbook (.xlsx), then upload again.",
      );
    else
      throw new CompanyError(
        400,
        "INVALID_FILE",
        "Upload the .xlsx template (a .csv with the same columns also works).",
      );
  } catch (error) {
    if (error instanceof SpreadsheetError)
      throw new CompanyError(400, "INVALID_FILE", error.message);
    if (error instanceof CompanyError) throw error;
    throw new CompanyError(
      400,
      "INVALID_FILE",
      "The file could not be read. Save it again as .xlsx (or UTF-8 .csv) and upload it.",
    );
  }
  const headerIndex = table.findIndex((row) => row.some((cell) => cell));
  if (headerIndex < 0)
    throw new CompanyError(400, "EMPTY_FILE", "The file is empty.");
  const headers = table[headerIndex],
    mapping = new Map<number, MethodColumnKey>(),
    ignored: string[] = [];
  headers.forEach((header, index) => {
    if (!header) return;
    const key = matchColumn(template, header);
    if (key && ![...mapping.values()].includes(key)) mapping.set(index, key);
    else ignored.push(header);
  });
  const missing = methodColumns(template).filter(
    (column) => column.required && ![...mapping.values()].includes(column.key),
  );
  if (missing.length)
    throw new CompanyError(
      400,
      "MISSING_COLUMNS",
      `The file is missing ${missing.map((column) => `"${column.header}"`).join(", ")}. Download the ${template.label} template and copy your rows into it.`,
    );
  const rows: ParsedMethodFile["rows"] = [];
  for (let i = headerIndex + 1; i < table.length; i++) {
    const input: MethodRowInput = {};
    for (const [index, key] of mapping) {
      const value = (table[i][index] ?? "").trim();
      if (value) input[key] = value.slice(0, 10000);
    }
    if (!Object.keys(input).length) continue;
    rows.push({ row_number: i + 1, input });
  }
  if (!rows.length)
    throw new CompanyError(
      400,
      "EMPTY_FILE",
      "The file has a header row but no companies under it.",
    );
  if (rows.length > methodUploadLimits.maxRows)
    throw new CompanyError(
      413,
      "TOO_MANY_ROWS",
      `The file has ${rows.length} companies. Upload at most ${methodUploadLimits.maxRows} at a time.`,
    );
  return { rows, ignored_columns: ignored, sheet };
}

class RowProblem extends Error {
  readonly stage: "data" | "test" | "saved";
  constructor(message: string, stage: "data" | "test" | "saved") {
    super(message);
    this.stage = stage;
  }
}

type PreparedRow = {
  company: Record<string, unknown>;
  domain: string;
  config: BoardConfig;
  board_url: string;
  board_key: string;
};

/** Applies the data rules to one row. Throws RowProblem with a plain-language reason. */
export function prepareRow(
  template: MethodTemplate,
  input: MethodRowInput,
): PreparedRow {
  const provider = template.provider,
    label = template.label,
    companyInput: Record<string, string> = {};
  for (const [key, target] of [
    ["company_name", "name"],
    ["website_url", "website_url"],
    ["careers_url", "careers_url"],
    ["industry", "industry"],
    ["headquarters_country", "headquarters_country"],
    ["internal_notes", "internal_notes"],
  ] as const)
    if (input[key]) companyInput[target] = input[key]!;
  if (!companyInput.name)
    throw new RowProblem("Company name is empty.", "data");
  if (!companyInput.website_url)
    throw new RowProblem("Company website is empty.", "data");
  if (
    companyInput.website_url &&
    !/^[a-z][a-z0-9+.-]*:\/\//i.test(companyInput.website_url)
  )
    companyInput.website_url = "https://" + companyInput.website_url;
  const company = validateCompany(companyInput);
  const fieldNames: Record<string, string> = {
    name: "Company name",
    website_url: "Company website",
    careers_url: "Careers page",
    industry: "Industry",
    headquarters_country: "Headquarters country",
    internal_notes: "Notes",
  };
  const fieldErrors = Object.entries(company.fields);
  if (fieldErrors.length)
    throw new RowProblem(
      fieldErrors
        .map(([key, error]) => `${fieldNames[key] ?? key}: ${error}`)
        .join(" "),
      "data",
    );
  const board = (input.board ?? "").trim(),
    regionText = (input.region ?? "").trim().toLowerCase(),
    regions = methodRegions(provider);
  if (!board) throw new RowProblem(`${template.boardLabel} is empty.`, "data");
  if (regionText && !(regions as readonly string[]).includes(regionText))
    throw new RowProblem(
      `Region "${input.region}" is not used by ${label}. Use ${regions.join(" or ")}, or leave it empty.`,
      "data",
    );
  const identifier = provider === "ashby" ? board.replace(/%20/gi, " ") : board;
  let config: BoardConfig | null = null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(board))
    try {
      config = boardConfig({
        provider,
        board_identifier: identifier,
        api_region: regionText || "global",
      });
    } catch (error) {
      if (!board.includes("/"))
        throw new RowProblem(
          `"${board}" is not a valid ${label} board. ${(error as Error).message}`,
          "data",
        );
    }
  if (!config) {
    const detection = detectBoard(
      /^https?:\/\//i.test(board)
        ? board.replace(/^http:\/\//i, "https://")
        : "https://" + board,
    );
    if (detection.status !== "supported")
      throw new RowProblem(
        detection.status === "invalid"
          ? `The board link is not valid: ${detection.message}`
          : `This link is not a ${label} board. ${template.boardHelp}`,
        "data",
      );
    if (detection.config.provider !== provider)
      throw new RowProblem(
        `This link is a ${providers[detection.config.provider].label} board, not ${label}. Add it under ${providers[detection.config.provider].label}.`,
        "data",
      );
    if (regionText && regionText !== detection.config.api_region)
      throw new RowProblem(
        `The link points to the ${detection.config.api_region} region but Region says ${regionText}. Clear Region or fix the link.`,
        "data",
      );
    config = detection.config;
  }
  return {
    company: company.data,
    domain: websiteDomain(String(company.data.website_url)),
    config,
    board_url: officialBoardUrl(config),
    board_key: [
      config.provider,
      config.api_region,
      config.board_identifier.toLowerCase(),
    ].join(":"),
  };
}

function testProblem(result: ConnectionResult, label: string) {
  const plain: Record<string, string> = {
    NOT_FOUND: `${label} says this board does not exist. Check the link or ID (and the region).`,
    ACCESS_DENIED: `${label} refused access to this board. It may be private or switched off.`,
    TIMEOUT: `${label} did not answer in time. Try this row again.`,
    NETWORK_ERROR: `${label} could not be reached. Try this row again.`,
    PROVIDER_RATE_LIMIT: `${label} asked us to slow down. Wait a minute and try this row again.`,
    PROVIDER_ERROR: `${label} had a temporary error. Try this row again.`,
    INVALID_RESPONSE: `${label} answered, but not with a job list. Check the link or ID.`,
    INVALID_JSON: `${label} answered, but not with a job list. Check the link or ID.`,
    INVALID_CONTENT_TYPE: `${label} answered with a web page instead of a job list. Check the link or ID.`,
    REDIRECT_BLOCKED: `${label} redirected the request, which usually means the board name is wrong.`,
  };
  return (
    ((result.error_code && plain[result.error_code]) ||
      result.error_message ||
      "The live test failed.") +
    (result.http_status ? ` (HTTP ${result.http_status})` : "")
  );
}

export function createMethodUpload(
  pool: Pool,
  secret: string,
  fetcher?: AtsFetch,
) {
  const receipts = connectionReceipts(secret),
    boards = createBoardRepository(pool),
    companies = createCompanyRepository(pool);

  async function concurrency() {
    const row = (
      await pool.query(
        "select configuration from public.sync_settings where id",
      )
    ).rows[0];
    return Number(row?.configuration?.provider_concurrency) || 2;
  }

  // Provider slots are shared with the sync workers and never wait, so a busy
  // provider is retried for up to a minute before the row is reported.
  async function liveTest(
    config: BoardConfig,
    slots: number,
  ): Promise<ConnectionResult> {
    const deadline = Date.now() + 60000;
    for (let attempt = 0; ; attempt++) {
      try {
        return await withProviderSlot(pool, config.provider, slots, () =>
          testConnection(config, fetcher),
        );
      } catch (error) {
        if ((error as Error).message !== "PROVIDER_BUSY") throw error;
        if (Date.now() > deadline)
          return {
            provider: config.provider,
            board_identifier: config.board_identifier,
            status: "failed",
            http_status: null,
            job_count: null,
            response_time_ms: 0,
            tested_at: new Date().toISOString(),
            error_code: "PROVIDER_ERROR",
            error_message: "Busy",
          };
        await new Promise((resolve) =>
          setTimeout(resolve, Math.min(2000, 200 * (attempt + 1))),
        );
      }
    }
  }

  async function saved(prepared: PreparedRow[]) {
    const domains = [...new Set(prepared.map((row) => row.domain))],
      keys = [...new Set(prepared.map((row) => row.board_key))];
    const companyRows = (
        await pool.query(
          "select id,name,status,website_domain from public.companies where website_domain=any($1::text[])",
          [domains],
        )
      ).rows,
      boardRows = (
        await pool.query(
          "select b.id,b.company_id,b.connection_status,b.last_test_job_count,b.is_enabled,c.name company_name,b.provider||':'||b.api_region||':'||lower(b.board_identifier) key from public.company_boards b join public.companies c on c.id=b.company_id where b.provider||':'||b.api_region||':'||lower(b.board_identifier)=any($1::text[])",
          [keys],
        )
      ).rows;
    return {
      companies: new Map(companyRows.map((row) => [row.website_domain, row])),
      boards: new Map(boardRows.map((row) => [row.key, row])),
    };
  }

  async function check(
    actor: string,
    provider: unknown,
    raw: unknown,
  ): Promise<MethodRowCheck[]> {
    const template = requireTemplate(provider),
      rows = rowList(raw, methodUploadLimits.checkBatch);
    const prepared = rows.map((row) => {
      try {
        return { row, prepared: prepareRow(template, row.input) };
      } catch (error) {
        if (!(error instanceof RowProblem)) throw error;
        return { row, problem: error };
      }
    });
    const lookup = await saved(
        prepared.flatMap((item) => (item.prepared ? [item.prepared] : [])),
      ),
      slots = await concurrency();
    return inBatches(prepared, slots, async (item): Promise<MethodRowCheck> => {
      const base: MethodRowCheck = {
        row_number: item.row.row_number,
        status: "failed",
        input: item.row.input,
        company_name: item.row.input.company_name ?? "",
        website_domain: item.prepared?.domain ?? null,
        board_identifier: item.prepared?.config.board_identifier ?? null,
        api_region: item.prepared?.config.api_region ?? null,
        board_url: item.prepared?.board_url ?? null,
        board_key: item.prepared?.board_key ?? null,
        company: null,
        job_count: null,
        response_time_ms: null,
        stage: null,
        problem: null,
        notes: [],
        verification_receipt: null,
      };
      if (!item.prepared)
        return { ...base, stage: "data", problem: item.problem!.message };
      const row = item.prepared,
        company = lookup.companies.get(row.domain),
        board = lookup.boards.get(row.board_key);
      base.company = company
        ? { id: company.id, name: company.name, status: company.status }
        : null;
      if (company && company.name !== row.company.name)
        base.notes.push(
          `${row.domain} is already saved as "${company.name}". The board is added to that company and its name is kept.`,
        );
      if (company?.status === "inactive")
        base.notes.push(
          `${company.name} is inactive, so this board will not sync until the company is activated.`,
        );
      if (board && board.company_id !== company?.id)
        return {
          ...base,
          stage: "saved",
          problem: `This board is already used by ${board.company_name}. One board can belong to one company only.`,
        };
      const result = await liveTest(row.config, slots);
      base.job_count = result.job_count;
      base.response_time_ms = result.response_time_ms;
      if (result.status !== "connected")
        return {
          ...base,
          stage: "test",
          problem: testProblem(result, template.label),
        };
      if (result.job_count === 0)
        base.notes.push(
          "The board works but has no open jobs right now. It is still added and synced.",
        );
      if (board)
        return {
          ...base,
          status: "existing",
          notes: [
            ...base.notes,
            `Already set up under ${board.company_name}${board.is_enabled ? "" : " (board switched off)"}. Nothing to add.`,
          ],
        };
      return {
        ...base,
        status: "ready",
        verification_receipt: receipts.issue(actor, row.config, result),
      };
    });
  }

  async function add(
    actor: string,
    provider: unknown,
    raw: unknown,
  ): Promise<MethodRowResult[]> {
    const template = requireTemplate(provider),
      rows = rowList(raw, methodUploadLimits.addBatch, true),
      slots = await concurrency(),
      results: MethodRowResult[] = [];
    for (const item of rows) {
      const result: MethodRowResult = {
        row_number: item.row_number,
        status: "failed",
        company_id: null,
        company_name: item.input.company_name ?? "",
        board_id: null,
        company_created: false,
        problem: null,
      };
      results.push(result);
      try {
        const row = prepareRow(template, item.input);
        // The check's receipt proves the live test; an expired one (over 5
        // minutes) is replaced by a fresh test rather than skipping it.
        let verification: ConnectionResult | undefined;
        try {
          verification = receipts.read(
            item.verification_receipt,
            actor,
            row.config,
          );
        } catch {
          verification = undefined;
        }
        if (!verification) {
          verification = await liveTest(row.config, slots);
          if (verification.status !== "connected")
            throw new RowProblem(
              testProblem(verification, template.label),
              "test",
            );
        }
        const lookup = await saved([row]);
        let company = lookup.companies.get(row.domain) ?? null;
        const board = lookup.boards.get(row.board_key);
        if (board) {
          if (board.company_id !== company?.id)
            throw new RowProblem(
              `This board is already used by ${board.company_name}.`,
              "saved",
            );
          Object.assign(result, {
            status: "existing",
            company_id: board.company_id,
            company_name: board.company_name,
            board_id: board.id,
          });
          continue;
        }
        if (!company) {
          try {
            company = await companies.write(actor, row.company);
            result.company_created = true;
          } catch (error) {
            if ((error as { code?: string }).code !== "DUPLICATE_COMPANY")
              throw error;
            company = (await saved([row])).companies.get(row.domain) ?? null;
          }
        }
        if (!company)
          throw new RowProblem("The company could not be saved.", "saved");
        result.company_id = company.id;
        result.company_name = company.name;
        const parsed = validateBoard({
          company_id: company.id,
          provider: row.config.provider,
          api_region: row.config.api_region,
          board_identifier: row.config.board_identifier,
          board_name: (company.name + " " + template.label).slice(0, 200),
          board_url: row.board_url,
          is_enabled: true,
        });
        const saved_board = await boards.write(
          actor,
          parsed.data,
          undefined,
          undefined,
          verification,
        );
        result.board_id = saved_board.id;
        result.status = "added";
      } catch (error) {
        if (error instanceof RowProblem) result.problem = error.message;
        else if (error instanceof AtsError || error instanceof CompanyError)
          result.problem =
            (result.company_created
              ? "The company was added, but its board was not: "
              : "") + error.message;
        else throw error;
      }
    }
    return results;
  }

  return { check, add };
}

function rowList(raw: unknown, max: number, withReceipt = false) {
  const value =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>).rows
      : null;
  if (!Array.isArray(value) || !value.length || value.length > max)
    throw new AtsError(
      400,
      "INVALID_INPUT",
      `Send between 1 and ${max} rows at a time.`,
    );
  const keys: MethodColumnKey[] = [
    "company_name",
    "website_url",
    "board",
    "region",
    "careers_url",
    "industry",
    "headquarters_country",
    "internal_notes",
  ];
  return value.map((item) => {
    const row =
      item && typeof item === "object" && !Array.isArray(item)
        ? (item as Record<string, unknown>)
        : null;
    const input =
      row?.input && typeof row.input === "object" && !Array.isArray(row.input)
        ? (row.input as Record<string, unknown>)
        : null;
    if (
      !row ||
      !input ||
      !Number.isSafeInteger(row.row_number) ||
      Object.keys(input).some(
        (key) =>
          !keys.includes(key as MethodColumnKey) ||
          typeof input[key] !== "string" ||
          (input[key] as string).length > 10000,
      ) ||
      (withReceipt &&
        row.verification_receipt != null &&
        typeof row.verification_receipt !== "string")
    )
      throw new AtsError(400, "INVALID_INPUT", "Send valid company rows.");
    return {
      row_number: row.row_number as number,
      input: input as MethodRowInput,
      verification_receipt: row.verification_receipt as string | undefined,
    };
  });
}

/** Runs `task` over `items` with at most `limit` running at once, keeping order. */
async function inBatches<T, R>(
  items: T[],
  limit: number,
  task: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from(
      { length: Math.max(1, Math.min(limit, items.length)) },
      async () => {
        while (next < items.length) {
          const index = next++;
          results[index] = await task(items[index]);
        }
      },
    ),
  );
  return results;
}
