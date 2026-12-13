import type { Pool, PoolClient } from "pg";
import { createHash } from "node:crypto";
import { CompanyError } from "../../src/shared/companies.ts";
import { boundedPage, requireUuid } from "../../src/shared/admin.ts";
import {
  importMapping,
  importPreferences,
  mappingSuggestions,
} from "../../src/shared/imports.ts";
import { csvExport, parseCompanyCsv, validateImportRow } from "./csv.ts";
export const operationsQueue = "admin-operations";
export async function adminAudit(
  db: Pick<PoolClient, "query">,
  actor: string | null,
  action: string,
  entity: string | null,
  fields: Record<string, unknown> = {},
  reason?: string,
  correlation?: string,
  previous: Record<string, unknown> = {},
) {
  await db.query(
    "insert into directapply_auth.security_audit_log(event,outcome,actor_id,target_id,entity_type,changed_fields,new_values,reason,correlation_id,previous_values) values($1,'success',$2,$3,$4,$5,$6,$7,$8,$9)",
    [
      action,
      actor,
      entity,
      action.split(".")[0],
      Object.keys(fields),
      JSON.stringify(fields),
      reason ?? null,
      correlation ?? null,
      JSON.stringify(previous),
    ],
  );
}
export async function queueAdminTask(
  db: Pick<PoolClient, "query">,
  kind: string,
  actor: string,
  batch: string | null,
  board: string | null = null,
  row: string | null = null,
) {
  const existing = (
    await db.query(
      "select id,batch_id from public.admin_tasks where kind=$1 and status in ('pending','running','retry') and (($1='connection_verify' and board_id=$3) or ($1<>'connection_verify' and batch_id=$2))",
      [kind, batch, board],
    )
  ).rows[0];
  if (existing) {
    if (kind === "connection_verify" && existing.batch_id !== batch)
      throw new CompanyError(
        409,
        "BOARD_VERIFICATION_BUSY",
        "This board already has a verification task. Retry after it finishes.",
      );
    return existing.id;
  }
  const task = (
    await db.query(
      "insert into public.admin_tasks(kind,batch_id,board_id,row_id,requested_by) values($1,$2,$3,$4,$5) on conflict do nothing returning id",
      [kind, batch, board, row, actor],
    )
  ).rows[0];
  if (task) return task.id;
  const concurrent = (
    await db.query(
      "select id,batch_id from public.admin_tasks where kind=$1 and status in ('pending','running','retry') and (($1='connection_verify' and board_id=$3) or ($1<>'connection_verify' and batch_id=$2))",
      [kind, batch, board],
    )
  ).rows[0];
  if (
    concurrent &&
    kind === "connection_verify" &&
    concurrent.batch_id !== batch
  )
    throw new CompanyError(
      409,
      "BOARD_VERIFICATION_BUSY",
      "This board already has a verification task. Retry after it finishes.",
    );
  return concurrent?.id;
}
export function createImportRepository(pool: Pool) {
  async function configuration() {
    return (
      await pool.query(
        "select configuration from public.admin_settings where id",
      )
    ).rows[0].configuration;
  }
  async function upload(
    actor: string,
    bytes: Uint8Array,
    filename: string,
    mime: string,
  ) {
    const config = await configuration(),
      start = performance.now(),
      parsed = parseCompanyCsv(bytes, filename, mime, config),
      parseMs = Math.round(performance.now() - start),
      client = await pool.connect();
    try {
      await client.query("begin");
      const batch = (
        await client.query(
          "insert into public.company_import_batches(filename,total_rows,headers,column_mapping,created_by,parse_ms) values($1,$2,$3,$4,$5,$6) returning id",
          [
            filename,
            parsed.rows.length,
            JSON.stringify(parsed.headers),
            JSON.stringify(mappingSuggestions(parsed.headers)),
            actor,
            parseMs,
          ],
        )
      ).rows[0];
      for (let offset = 0; offset < parsed.rows.length; offset += 500)
        await client.query(
          "insert into public.company_import_rows(batch_id,row_number,source_values) select $1,x.row_number,x.source_values from jsonb_to_recordset($2) x(row_number integer,source_values jsonb)",
          [
            batch.id,
            JSON.stringify(
              parsed.rows.slice(offset, offset + 500).map((values, index) => ({
                row_number: offset + index + 1,
                source_values: values,
              })),
            ),
          ],
        );
      await adminAudit(
        client,
        actor,
        "import.uploaded",
        batch.id,
        { filename, rows: parsed.rows.length },
        undefined,
        batch.id,
      );
      await client.query("commit");
      return batch.id;
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }
  async function get(id: string, params = new URLSearchParams()) {
    requireUuid(id);
    const batch = (
      await pool.query(
        "select * from public.company_import_batches where id=$1",
        [id],
      )
    ).rows[0];
    if (!batch)
      throw new CompanyError(
        404,
        "IMPORT_NOT_FOUND",
        "Import batch not found.",
      );
    const page = boundedPage(params),
      values: unknown[] = [id],
      filters = ["batch_id=$1"];
    const bind = (v: unknown) => {
      values.push(v);
      return "$" + values.length;
    };
    if (params.get("status"))
      filters.push(
        `(validation_status=${bind(params.get("status"))} or processing_status=$${values.length})`,
      );
    if (params.get("q")) {
      const q = params.get("q")!;
      if (q.length > 200)
        throw new CompanyError(400, "INVALID_SEARCH", "Search is too long.");
      filters.push(`(source_values::text ilike ${bind("%" + q + "%")})`);
    }
    const where = filters.join(" and "),
      total = (
        await pool.query(
          `select count(*)::int n from public.company_import_rows where ${where}`,
          values,
        )
      ).rows[0].n;
    const rows = (
      await pool.query(
        `select * from public.company_import_rows where ${where} order by row_number limit 50 offset $${values.length + 1}`,
        [...values, (page - 1) * 50],
      )
    ).rows;
    const tasks = (
        await pool.query(
          "select kind,status,count(*)::int count from public.admin_tasks where batch_id=$1 group by kind,status",
          [id],
        )
      ).rows,
      sync = (
        await pool.query(
          "select status,count(*)::int runs,coalesce(sum(new_jobs),0)::int jobs_discovered from public.sync_runs where import_batch_id=$1 group by status",
          [id],
        )
      ).rows;
    const summary = (
      await pool.query(
        "select count(*) filter(where validation_status='valid')::int valid,count(*) filter(where validation_status='invalid')::int invalid,count(*) filter(where validation_status='conflict')::int conflicts,count(*) filter(where validation_status='duplicate')::int duplicates,count(distinct domain_key) filter(where company_action='create' and validation_status='valid' and not is_excluded)::int new_companies,count(distinct company_id)::int existing_companies,count(distinct board_key) filter(where board_action='create' and validation_status='valid' and not is_excluded)::int new_boards,count(distinct board_id)::int existing_boards,count(*) filter(where validation_status='valid' and board_key is null)::int without_ats,count(*) filter(where is_excluded)::int excluded from public.company_import_rows where batch_id=$1",
        [id],
      )
    ).rows[0];
    return {
      batch,
      rows,
      total,
      page,
      page_size: 50,
      summary,
      tasks,
      synchronizations: sync,
    };
  }
  async function history(params: URLSearchParams) {
    const page = boundedPage(params),
      where = params.get("status") ? "where status=$1" : "",
      values = params.get("status") ? [params.get("status")] : [];
    return {
      items: (
        await pool.query(
          `select id,filename,status,total_rows,processed_rows,companies_created,boards_created,failed_rows,created_at,completed_at from public.company_import_batches ${where} order by created_at desc,id limit 25 offset $${values.length + 1}`,
          [...values, (page - 1) * 25],
        )
      ).rows,
      total: (
        await pool.query(
          `select count(*)::int n from public.company_import_batches ${where}`,
          values,
        )
      ).rows[0].n,
      page,
      page_size: 25,
    };
  }
  async function map(actor: string, id: string, input: unknown) {
    requireUuid(id);
    const client = await pool.connect();
    try {
      await client.query("begin");
      const batch = (
        await client.query(
          "select * from public.company_import_batches where id=$1 for update",
          [id],
        )
      ).rows[0];
      if (
        !batch ||
        !["uploaded", "preview"].includes(batch.status) ||
        Date.now() - +new Date(batch.created_at) >
          (await configuration()).upload_ttl_hours * 3600000
      )
        throw new CompanyError(
          409,
          "IMPORT_STATE",
          "Only an unconfirmed upload can be mapped.",
        );
      const mapping = importMapping(input, batch.headers);
      await client.query(
        "update public.company_import_batches set column_mapping=$2,status='validating',version=version+1 where id=$1",
        [id, JSON.stringify(mapping)],
      );
      await client.query(
        "update public.company_import_rows set validation_status='pending',processing_status='pending',error_code=null,error_message=null where batch_id=$1",
        [id],
      );
      await queueAdminTask(client, "company_validate", actor, id);
      await adminAudit(
        client,
        actor,
        "import.validation_queued",
        id,
        {},
        undefined,
        id,
      );
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }
  async function confirm(
    actor: string,
    id: string,
    input: unknown,
    version: unknown,
  ) {
    requireUuid(id);
    const preferences = importPreferences(input),
      client = await pool.connect();
    try {
      await client.query("begin");
      const batch = (
        await client.query(
          "select * from public.company_import_batches where id=$1 for update",
          [id],
        )
      ).rows[0];
      if (
        !batch ||
        batch.status !== "preview" ||
        batch.version !== version ||
        Date.now() - +new Date(batch.created_at) >
          (await configuration()).upload_ttl_hours * 3600000
      )
        throw new CompanyError(
          409,
          "IMPORT_STATE",
          "Reload a validated preview before confirming.",
        );
      const invalid = (
        await client.query(
          "select count(*)::int n from public.company_import_rows where batch_id=$1 and validation_status<>'valid' and not is_excluded",
          [id],
        )
      ).rows[0].n;
      if (invalid && !preferences.skip_invalid)
        throw new CompanyError(
          400,
          "INVALID_ROWS",
          "Correct invalid rows or enable skipping invalid records.",
        );
      await client.query(
        "update public.company_import_batches set status='pending',confirmed_at=clock_timestamp(),import_configuration=$2,version=version+1 where id=$1",
        [id, JSON.stringify(preferences)],
      );
      await queueAdminTask(client, "company_import", actor, id);
      await adminAudit(
        client,
        actor,
        "import.confirmed",
        id,
        { preferences },
        undefined,
        id,
      );
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }
  async function action(
    actor: string,
    id: string,
    action: string,
    rowIds: string[] = [],
    excluded = true,
  ) {
    requireUuid(id);
    const client = await pool.connect();
    try {
      await client.query("begin");
      const batch = (
        await client.query(
          "select * from public.company_import_batches where id=$1 for update",
          [id],
        )
      ).rows[0];
      if (!batch)
        throw new CompanyError(404, "IMPORT_NOT_FOUND", "Import not found.");
      if (action === "exclude") {
        if (
          batch.status !== "preview" ||
          rowIds.length > 10000 ||
          rowIds.some((row) => !requireUuid(row))
        )
          throw new CompanyError(400, "INVALID_ROWS", "Select preview rows.");
        await client.query(
          "update public.company_import_rows set is_excluded=$3 where batch_id=$1 and id=any($2::uuid[])",
          [id, rowIds, excluded],
        );
        await client.query(
          "update public.company_import_batches set version=version+1 where id=$1",
          [id],
        );
      } else if (action === "cancel") {
        await client.query(
          "update public.company_import_batches set cancel_requested=true,status=case when status in ('uploaded','preview','pending') then 'cancelled' else status end,completed_at=case when status in ('uploaded','preview','pending') then clock_timestamp() else completed_at end where id=$1",
          [id],
        );
        await client.query(
          "update public.admin_tasks set cancel_requested=true where batch_id=$1 and status in ('pending','running','retry')",
          [id],
        );
        await client.query(
          "update public.sync_runs set cancel_requested=true where import_batch_id=$1 and status in ('pending','retry')",
          [id],
        );
      } else if (action === "retry") {
        if (
          !batch.confirmed_at ||
          !["partial", "failed", "cancelled"].includes(batch.status)
        )
          throw new CompanyError(
            409,
            "IMPORT_STATE",
            "Only unsuccessful imports can be retried.",
          );
        await client.query(
          "update public.company_import_rows set processing_status='pending',error_code=null,error_message=null where batch_id=$1 and processing_status in ('failed','pending') and validation_status='valid' and not is_excluded",
          [id],
        );
        await client.query(
          "update public.company_import_batches set status='pending',cancel_requested=false,completed_at=null where id=$1",
          [id],
        );
        await queueAdminTask(client, "company_import", actor, id);
      } else if (action === "retry-connections") {
        const failed = (
          await client.query(
            "select distinct t.board_id,t.row_id from public.admin_tasks t where t.batch_id=$1 and t.kind='connection_verify' and t.status='failed' limit 100",
            [id],
          )
        ).rows;
        for (const row of failed)
          await queueAdminTask(
            client,
            "connection_verify",
            actor,
            id,
            row.board_id,
            row.row_id,
          );
      } else
        throw new CompanyError(400, "INVALID_ACTION", "Unknown import action.");
      await adminAudit(
        client,
        actor,
        "import." + action,
        id,
        { rows: rowIds.length },
        undefined,
        id,
      );
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }
  async function exportRows(id: string, invalidOnly = false) {
    requireUuid(id);
    const batch = (
      await pool.query(
        "select headers from public.company_import_batches where id=$1",
        [id],
      )
    ).rows[0];
    if (!batch)
      throw new CompanyError(404, "IMPORT_NOT_FOUND", "Import not found.");
    const rows = (
      await pool.query(
        `select * from public.company_import_rows where batch_id=$1 ${invalidOnly ? "and (validation_status in ('invalid','conflict','duplicate') or processing_status='failed')" : ""} order by row_number limit 10000`,
        [id],
      )
    ).rows;
    return csvExport(
      [
        "row_number",
        ...batch.headers,
        "validation_status",
        "processing_status",
        "error_message",
      ],
      rows.map((row) => [
        row.row_number,
        ...batch.headers.map(
          (header: string) => row.source_values[header] ?? "",
        ),
        row.validation_status,
        row.processing_status,
        row.error_message,
      ]),
    );
  }
  async function validateBatch(
    id: string,
    scope: (client: PoolClient) => Promise<void>,
  ) {
    const started = performance.now(),
      batch = (
        await pool.query(
          "select * from public.company_import_batches where id=$1",
          [id],
        )
      ).rows[0];
    const rows = (
      await pool.query(
        "select id,row_number,source_values from public.company_import_rows where batch_id=$1 order by row_number",
        [id],
      )
    ).rows;
    const normalized = rows.map((row) => {
        try {
          const input = validateImportRow(
            row.source_values,
            batch.column_mapping,
            30,
          );
          return {
            ...row,
            input,
            identity_hash: createHash("sha256")
              .update(JSON.stringify(input))
              .digest("hex"),
          };
        } catch (error) {
          return { ...row, error: (error as Error).message.slice(0, 1000) };
        }
      }),
      validationMs = performance.now() - started,
      duplicateStart = performance.now(),
      domains = [
        ...new Set(
          normalized.flatMap((row) =>
            "input" in row ? [row.input.domain] : [],
          ),
        ),
      ],
      keys = [
        ...new Set(
          normalized.flatMap((row) =>
            "input" in row && row.input.board_key ? [row.input.board_key] : [],
          ),
        ),
      ];
    const companies = new Map(
        (
          await pool.query(
            "select id,website_domain,name,status from public.companies where website_domain=any($1::text[])",
            [domains],
          )
        ).rows.map((row) => [row.website_domain, row]),
      ),
      boards = new Map(
        (
          await pool.query(
            "select id,company_id,provider||':'||api_region||':'||lower(board_identifier) key from public.company_boards where provider||':'||api_region||':'||lower(board_identifier)=any($1::text[])",
            [keys],
          )
        ).rows.map((row) => [row.key, row]),
      ),
      seen = new Set(),
      seenBoards = new Map<string, string>(),
      names = new Map<string, string>();
    const outcomes = normalized.map((row) => {
      if (!("input" in row))
        return {
          id: row.id,
          validation_status: "invalid",
          error_code: "INVALID_ROW",
          error_message: row.error,
          warnings: [],
        };
      const data = row.input,
        c = companies.get(data.domain),
        b = data.board_key ? boards.get(data.board_key) : undefined;
      let status = "valid",
        error: null | string = null;
      const warnings = [...data.warnings];
      if (seen.has(row.identity_hash)) status = "duplicate";
      else if (
        (b && (!c || b.company_id !== c.id)) ||
        (data.board_key &&
          seenBoards.has(data.board_key) &&
          seenBoards.get(data.board_key) !== data.domain)
      ) {
        status = "conflict";
        error = "This ATS board belongs to a different company.";
      } else if (data.board_key && seenBoards.has(data.board_key)) {
        status = "duplicate";
        error = "This board is repeated in the uploaded CSV.";
      }
      if (
        (names.has(data.domain) &&
          names.get(data.domain) !== data.company.name) ||
        (c && c.name !== data.company.name)
      )
        warnings.push(
          "Conflicting company names share this domain; existing values are preserved unless explicitly selected for update.",
        );
      if (c?.status === "inactive")
        warnings.push(
          "Existing company is inactive and will not be reactivated or synchronized.",
        );
      seen.add(row.identity_hash);
      if (data.board_key) seenBoards.set(data.board_key, data.domain);
      names.set(data.domain, data.company.name);
      return {
        id: row.id,
        validated_input: data,
        domain_key: data.domain,
        board_key: data.board_key,
        identity_hash: row.identity_hash,
        company_id: c?.id ?? null,
        board_id: b?.id ?? null,
        validation_status: status,
        company_action: c ? "reuse" : "create",
        board_action: !data.board ? "none" : b ? "reuse" : "create",
        error_code: error
          ? "BOARD_OWNERSHIP"
          : status === "duplicate"
            ? "DUPLICATE_ROW"
            : null,
        error_message: error,
        warnings,
      };
    });
    const client = await pool.connect();
    try {
      await client.query("begin");
      await scope(client);
      for (let offset = 0; offset < outcomes.length; offset += 500)
        await client.query(
          "update public.company_import_rows r set validated_input=x.validated_input,domain_key=x.domain_key,board_key=x.board_key,identity_hash=x.identity_hash,company_id=x.company_id,board_id=x.board_id,validation_status=x.validation_status,company_action=x.company_action,board_action=x.board_action,error_code=x.error_code,error_message=x.error_message,warnings=x.warnings from jsonb_to_recordset($1) x(id uuid,validated_input jsonb,domain_key text,board_key text,identity_hash text,company_id uuid,board_id uuid,validation_status text,company_action text,board_action text,error_code text,error_message text,warnings jsonb) where r.id=x.id",
          [JSON.stringify(outcomes.slice(offset, offset + 500))],
        );
      await client.query(
        "update public.company_import_batches set status='preview',valid_rows=$2,invalid_rows=$3,validation_ms=$4,duplicate_ms=$5,version=version+1 where id=$1",
        [
          id,
          outcomes.filter((row) => row.validation_status === "valid").length,
          outcomes.filter((row) => row.validation_status !== "valid").length,
          Math.round(validationMs),
          Math.round(performance.now() - duplicateStart),
        ],
      );
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }
  return {
    configuration,
    upload,
    get,
    history,
    map,
    confirm,
    action,
    exportRows,
    validateBatch,
  };
}
