import type { Pool } from "pg";
import { CompanyError } from "../../src/shared/companies.ts";
import {
  adminInput,
  boundedPage,
  recordInput,
  requireUuid,
} from "../../src/shared/admin.ts";
import { adminAudit, queueAdminTask } from "../imports/repository.ts";
import { createCompanyRepository } from "../companies/repository.ts";
import { csvExport } from "../imports/csv.ts";
export function createAdministration(pool: Pool) {
  async function settings() {
    return (await pool.query("select * from public.admin_settings where id"))
      .rows[0];
  }
  async function saveSettings(actor: string, raw: unknown) {
    const input = adminInput(raw),
      client = await pool.connect();
    try {
      await client.query("begin");
      const old = (
        await client.query(
          "select * from public.admin_settings where id for update",
        )
      ).rows[0];
      if (old.version !== input.version)
        throw new CompanyError(
          409,
          "VERSION_CONFLICT",
          "Reload settings before saving.",
        );
      const { version: _, ...changes } = input,
        merged = { ...old.configuration, ...changes };
      if (merged.worker_unavailable_seconds <= merged.worker_warning_seconds)
        throw new CompanyError(
          400,
          "INVALID_THRESHOLDS",
          "Worker unavailable threshold must exceed the warning threshold.",
        );
      await client.query(
        "update public.admin_settings set configuration=$1,version=version+1,updated_by=$2,updated_at=clock_timestamp() where id",
        [JSON.stringify(merged), actor],
      );
      await adminAudit(
        client,
        actor,
        "settings.updated",
        null,
        changes,
        undefined,
        undefined,
        Object.fromEntries(
          Object.keys(changes).map((key) => [key, old.configuration[key]]),
        ),
      );
      await client.query("commit");
      return settings();
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }
  /**
   * What customers chose at sign-up: work type, roles and experience. These
   * tables only show a customer's own rows (row security), so each account is
   * read under its own id, in one read-only transaction.
   */
  async function withAnswers<T extends { id: string; role: string }>(
    rows: T[],
  ) {
    const customers = rows.filter((row) => row.role !== "admin");
    if (!customers.length) return rows;
    const answers = new Map<string, unknown>(),
      client = await pool.connect();
    try {
      await client.query("begin read only");
      for (const { id } of customers) {
        await client.query(
          "select set_config('directapply.customer_id', $1, true)",
          [id],
        );
        const found = (
          await client.query(
            `select j.experience_level, j.open_to_any_role,
                    array(select coalesce(r.name, pr.custom_role_text)
                            from public.customer_preferred_roles pr
                            left join public.job_roles r on r.id = pr.normalized_role_id
                           where pr.user_id = j.user_id
                           order by pr.preference_priority, pr.created_at) roles,
                    array(select w.workplace_type
                            from public.customer_preferred_workplace_types w
                           where w.user_id = j.user_id
                           order by w.workplace_type) workplace_types
               from public.customer_job_preferences j where j.user_id = $1`,
            [id],
          )
        ).rows[0];
        if (found) answers.set(id, found);
      }
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
    return rows.map((row) =>
      row.role === "admin"
        ? row
        : { ...row, answers: answers.get(row.id) ?? null },
    );
  }
  async function users(params: URLSearchParams) {
    const page = boundedPage(params),
      filters: string[] = [],
      values: unknown[] = [];
    const bind = (v: unknown) => {
      values.push(v);
      return "$" + values.length;
    };
    if (params.get("q")) {
      if (params.get("q")!.length > 200)
        throw new CompanyError(400, "INVALID_SEARCH", "Search is too long.");
      const key = bind("%" + params.get("q") + "%");
      filters.push("(u.name ilike " + key + " or u.email ilike " + key + ")");
    }
    if (params.get("role")) {
      if (!["admin", "user"].includes(params.get("role")!))
        throw new CompanyError(400, "INVALID_ROLE", "Choose admin or user.");
      filters.push("u.role=" + bind(params.get("role")));
    }
    if (params.get("verified")) {
      if (!["true", "false"].includes(params.get("verified")!))
        throw new CompanyError(
          400,
          "INVALID_FILTER",
          "Choose verified or unverified.",
        );
      filters.push(
        'u."emailVerified"=' + bind(params.get("verified") === "true"),
      );
    }
    if (params.get("status")) {
      if (!["active", "suspended"].includes(params.get("status")!))
        throw new CompanyError(
          400,
          "INVALID_STATUS",
          "Choose an account status.",
        );
      filters.push(
        `(u.banned and (u."banExpires" is null or u."banExpires">clock_timestamp()))=${bind(params.get("status") === "suspended")}`,
      );
    }
    const where = filters.length ? "where " + filters.join(" and ") : "";
    return {
      items: await withAnswers(
        (
          await pool.query(
            `select u.id,u.name,u.email,u.role,u."createdAt" created_at,u."emailVerified" verified,u.banned,u."banExpires" ban_expires,(select count(*)::int from directapply_auth.session s where s."userId"=u.id and s."expiresAt">clock_timestamp()) active_sessions from directapply_auth."user" u ${where} order by u."createdAt" desc,u.id limit 25 offset $${values.length + 1}`,
            [...values, (page - 1) * 25],
          )
        ).rows,
      ),
      total: (
        await pool.query(
          `select count(*)::int n from directapply_auth."user" u ${where}`,
          values,
        )
      ).rows[0].n,
      page,
      page_size: 25,
    };
  }
  async function user(id: string) {
    requireUuid(id);
    const row = (
      await pool.query(
        'select id,name,email,role,"createdAt" created_at,"emailVerified" verified,banned,"banReason" ban_reason,"banExpires" ban_expires,(select count(*)::int from directapply_auth.session s where s."userId"=u.id and s."expiresAt">clock_timestamp()) active_sessions from directapply_auth."user" u where id=$1',
        [id],
      )
    ).rows[0];
    if (!row)
      throw new CompanyError(404, "USER_NOT_FOUND", "Account not found.");
    return (await withAnswers([row]))[0];
  }
  async function userAction(actor: string, id: string, raw: unknown) {
    requireUuid(id);
    const input = recordInput(raw, ["action", "reason"]);
    if (
      !["suspend", "restore", "revoke_sessions"].includes(
        String(input.action),
      ) ||
      typeof input.reason !== "string" ||
      input.reason.trim().length < 3 ||
      input.reason.length > 1000
    )
      throw new CompanyError(
        400,
        "INVALID_ACTION",
        "Choose an account action and enter a reason (3–1000 characters).",
      );
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query("select pg_advisory_xact_lock(681430150)");
      const old = (
        await client.query(
          'select id,role,banned from directapply_auth."user" where id=$1 for update',
          [id],
        )
      ).rows[0];
      if (!old)
        throw new CompanyError(404, "USER_NOT_FOUND", "Account not found.");
      // Administrators (including yourself) can't be suspended or signed out
      // from the Users page; administrator access changes use the trusted
      // operator procedure (scripts/admin-role.mjs). Restoring stays allowed.
      if (input.action !== "restore" && (id === actor || old.role === "admin"))
        throw new CompanyError(
          403,
          "ADMIN_ACCOUNT_PROTECTED",
          id === actor
            ? "You can't suspend or sign out your own account here."
            : "Administrator accounts can't be suspended or signed out here.",
        );
      if (input.action === "suspend")
        await client.query(
          'update directapply_auth."user" set banned=true,"banReason"=$2,"banExpires"=null,"updatedAt"=clock_timestamp() where id=$1',
          [id, input.reason.trim()],
        );
      if (input.action === "restore")
        await client.query(
          'update directapply_auth."user" set banned=false,"banReason"=null,"banExpires"=null,"updatedAt"=clock_timestamp() where id=$1',
          [id],
        );
      if (input.action !== "restore")
        await client.query(
          'delete from directapply_auth.session where "userId"=$1',
          [id],
        );
      await adminAudit(
        client,
        actor,
        "user." + input.action,
        id,
        {
          banned:
            input.action === "suspend"
              ? true
              : input.action === "restore"
                ? false
                : old.banned,
        },
        input.reason.trim(),
        undefined,
        { banned: old.banned },
      );
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      if ((error as { code?: string }).code === "23514")
        throw new CompanyError(
          409,
          "FINAL_ADMINISTRATOR",
          "The final usable administrator cannot be suspended, removed or demoted.",
        );
      throw error;
    } finally {
      client.release();
    }
  }
  async function audit(params: URLSearchParams) {
    const page = boundedPage(params),
      filters: string[] = [],
      values: unknown[] = [];
    const bind = (v: unknown) => {
      values.push(v);
      return "$" + values.length;
    };
    for (const key of ["actor_type", "entity_type", "outcome"])
      if (params.get(key)) {
        if (params.get(key)!.length > 100)
          throw new CompanyError(400, "INVALID_FILTER", "Filter is too long.");
        filters.push(key + "=" + bind(params.get(key)));
      }
    if (params.get("q")) {
      if (params.get("q")!.length > 200)
        throw new CompanyError(400, "INVALID_SEARCH", "Search is too long.");
      const key = bind("%" + params.get("q") + "%");
      filters.push(
        "(action ilike " +
          key +
          " or actor_name ilike " +
          key +
          " or reason ilike " +
          key +
          ")",
      );
    }
    for (const key of ["from", "to"])
      if (params.get(key)) {
        const date = params.get(key)!;
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
          !Number.isFinite(Date.parse(date))
        )
          throw new CompanyError(
            400,
            "INVALID_DATE",
            "Choose valid UTC dates.",
          );
        filters.push(
          "created_at " +
            (key === "from" ? ">=" : "<") +
            " " +
            bind(date) +
            "::timestamptz" +
            (key === "to" ? "+interval '1 day'" : ""),
        );
      }
    const where = filters.length ? "where " + filters.join(" and ") : "";
    return {
      items: (
        await pool.query(
          `select * from directapply_auth.admin_audit_events ${where} order by created_at desc,id limit 50 offset $${values.length + 1}`,
          [...values, (page - 1) * 50],
        )
      ).rows,
      total: (
        await pool.query(
          `select count(*)::int n from directapply_auth.admin_audit_events ${where}`,
          values,
        )
      ).rows[0].n,
      page,
      page_size: 50,
    };
  }
  async function bulk(actor: string, raw: unknown) {
    const data = recordInput(raw, ["action", "ids", "confirmed"]);
    if (
      !Array.isArray(data.ids) ||
      !data.ids.length ||
      data.ids.length > 50 ||
      new Set(data.ids).size !== data.ids.length ||
      data.ids.some((id) => typeof id !== "string" || !requireUuid(id))
    )
      throw new CompanyError(
        400,
        "INVALID_SELECTION",
        "Select 1–50 distinct companies.",
      );
    if (data.ids.length > 10 && data.confirmed !== true)
      throw new CompanyError(
        400,
        "CONFIRM_REQUIRED",
        "Confirm this larger bulk operation.",
      );
    const action = String(data.action);
    if (!["activate", "deactivate", "verify"].includes(action))
      throw new CompanyError(
        400,
        "INVALID_ACTION",
        "Choose an available company action.",
      );
    const result = [];
    if (!["activate", "deactivate"].includes(action)) {
      const count = (
        await pool.query(
          "select count(*)::int n from public.company_boards where company_id=any($1::uuid[])",
          [data.ids],
        )
      ).rows[0].n;
      if (count > 100)
        throw new CompanyError(
          400,
          "BOARD_LIMIT",
          "Select companies with at most 100 ATS boards per operation.",
        );
    }
    const companies = createCompanyRepository(pool);
    for (const id of data.ids as string[]) {
      try {
        const company = await companies.get(id);
        if (action === "activate" || action === "deactivate")
          await companies.write(
            actor,
            { status: action === "activate" ? "active" : "inactive" },
            id,
            company.version,
          );
        else {
          const boards = (
            await pool.query(
              "select * from public.company_boards where company_id=$1 order by id limit 100",
              [id],
            )
          ).rows;
          if (!boards.length)
            throw new CompanyError(
              409,
              "NO_BOARDS",
              "The company has no ATS boards.",
            );
          for (const board of boards) {
            if (action === "verify")
              await queueAdminTask(
                pool,
                "connection_verify",
                actor,
                null,
                board.id,
              );
          }
        }
        await adminAudit(pool, actor, "company.bulk_" + action, id, { action });
        result.push({ id, success: true });
      } catch (error) {
        result.push({
          id,
          success: false,
          code: (error as { code?: string }).code ?? "ACTION_FAILED",
          error: (error as Error).message,
        });
      }
    }
    return { results: result };
  }
  async function exportData(actor: string, kind: string, ids: string[] = []) {
    if (ids.length > 1000 || ids.some((id) => !requireUuid(id)))
      throw new CompanyError(
        400,
        "INVALID_SELECTION",
        "Export at most 1000 selected records.",
      );
    let headers: string[], rows: unknown[][];
    if (kind === "companies") {
      headers = [
        "company_name",
        "website_url",
        "careers_url",
        "industry",
        "company_size",
        "headquarters_city",
        "headquarters_country",
        "status",
      ];
      rows = (
        await pool.query(
          "select name,website_url,careers_url,industry,company_size,headquarters_city,headquarters_country,status from public.companies where cardinality($1::uuid[])=0 or id=any($1::uuid[]) order by name,id limit 10000",
          [ids],
        )
      ).rows.map((row) => Object.values(row));
    } else if (kind === "boards") {
      headers = [
        "company_name",
        "provider",
        "region",
        "identifier",
        "board_url",
        "enabled",
        "connection_status",
      ];
      rows = (
        await pool.query(
          "select c.name,b.provider,b.api_region,b.board_identifier,b.board_url,b.is_enabled,b.connection_status from public.company_boards b join public.companies c on c.id=b.company_id where cardinality($1::uuid[])=0 or c.id=any($1::uuid[]) order by c.name,b.id limit 10000",
          [ids],
        )
      ).rows.map((row) => Object.values(row));
    } else if (kind === "synchronization") {
      headers = [
        "run_id",
        "board_id",
        "provider",
        "trigger",
        "status",
        "started_at",
        "completed_at",
        "new",
        "updated",
        "unchanged",
        "closed",
        "reopened",
        "snapshot_complete",
      ];
      rows = (
        await pool.query(
          "select id,board_id,provider,trigger_type,status,started_at,completed_at,new_jobs,updated_jobs,unchanged_jobs,closed_jobs,reopened_jobs,snapshot_complete from public.sync_runs where status in ('failed','partial') order by scheduled_at desc limit 10000",
        )
      ).rows.map((row) => Object.values(row));
    } else if (kind === "quality") {
      headers = [
        "job_id",
        "company_name",
        "title",
        "provider",
        "normalization_status",
        "needs_review",
        "blocking_issues",
        "override_conflicts",
      ];
      rows = (
        await pool.query(
          "select j.id,c.name,e.data->>'title_normalized' title,j.source_provider,j.normalization_status,e.needs_review,e.publication_errors,e.override_conflicts from public.jobs j join public.companies c on c.id=j.company_id join public.job_effective_values e on e.job_id=j.id where c.status='active' and (e.needs_review or cardinality(e.publication_errors)>0) order by j.first_seen_at desc,j.id limit 10000",
        )
      ).rows.map((row) => Object.values(row));
    } else
      throw new CompanyError(
        400,
        "INVALID_EXPORT",
        "Choose companies, boards, synchronization or quality.",
      );
    await adminAudit(pool, actor, "export." + kind, null, {
      rows: rows.length,
    });
    return csvExport(headers, rows);
  }
  return {
    settings,
    saveSettings,
    users,
    user,
    userAction,
    audit,
    bulk,
    exportData,
  };
}
