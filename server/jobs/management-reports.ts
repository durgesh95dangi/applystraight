import type { Pool } from "pg";
import { adminAudit } from "../imports/repository.ts";
import { CustomerError } from "../../src/shared/customer.ts";
import {
  jobReportReasons,
  jobReportStatuses,
  validateJobReportReviewInput,
  type AdminJobReportItem,
  type AdminJobReportsResponse,
} from "../../src/shared/customer-completion.ts";
import { uuid } from "./queries.ts";

function toAdminReportItem(row: Record<string, any>): AdminJobReportItem {
  return {
    id: String(row.id),
    job_id: String(row.job_id),
    job_title: String(row.job_title),
    job_source_status: String(row.job_source_status),
    job_visibility_status: String(row.job_visibility_status),
    job_is_customer_eligible: Boolean(row.job_is_customer_eligible),
    company_id: String(row.company_id),
    company_name: String(row.company_name),
    reporter_type: row.reported_by_user_id ? "customer" : "guest",
    reason: row.reason,
    description: typeof row.description === "string" ? row.description : null,
    status: row.status,
    open_report_count: Number(row.open_report_count ?? 0),
    created_at: (row.created_at as Date).toISOString(),
    reviewed_at: row.reviewed_at
      ? (row.reviewed_at as Date).toISOString()
      : null,
    reviewed_by_name:
      typeof row.reviewed_by_name === "string" ? row.reviewed_by_name : null,
    resolution_notes:
      typeof row.resolution_notes === "string" ? row.resolution_notes : null,
    version: Number(row.version ?? 1),
  };
}

export function createJobReportsAdmin(pool: Pool) {
  async function list(
    params: URLSearchParams,
  ): Promise<AdminJobReportsResponse> {
    const allowed = ["status", "reason", "job_id", "page", "page_size"];
    if (
      [...params.keys()].some(
        (key) => !allowed.includes(key) || params.getAll(key).length !== 1,
      )
    ) {
      throw new CustomerError(
        400,
        "INVALID_QUERY",
        "Unsupported or repeated report filter parameters.",
      );
    }

    const status = params.get("status")?.trim() || "";
    if (
      status &&
      status !== "all" &&
      !jobReportStatuses.includes(status as (typeof jobReportStatuses)[number])
    ) {
      throw new CustomerError(
        400,
        "INVALID_STATUS",
        "Choose a valid report status.",
      );
    }

    const reason = params.get("reason")?.trim() || "";
    if (
      reason &&
      !jobReportReasons.includes(reason as (typeof jobReportReasons)[number])
    ) {
      throw new CustomerError(
        400,
        "INVALID_REASON",
        "Choose a valid report reason.",
      );
    }

    const jobId = params.get("job_id")?.trim() || "";
    if (jobId && !uuid(jobId)) {
      throw new CustomerError(400, "INVALID_JOB_ID", "Invalid job ID.");
    }

    const page = Number(params.get("page") || 1);
    const pageSize = Number(params.get("page_size") || 25);
    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 100000 ||
      ![10, 25, 50, 100].includes(pageSize)
    ) {
      throw new CustomerError(
        400,
        "INVALID_QUERY",
        "Choose valid pagination parameters.",
      );
    }

    const values: unknown[] = [];
    const bind = (v: unknown) => {
      values.push(v);
      return `$${values.length}`;
    };
    const where: string[] = [];
    if (status && status !== "all") where.push(`r.status = ${bind(status)}`);
    if (reason) where.push(`r.reason = ${bind(reason)}`);
    if (jobId) where.push(`r.job_id = ${bind(jobId)}::uuid`);

    const whereSql = where.length ? `where ${where.join(" and ")}` : "";
    const countFilter = jobId ? `where job_id = $1::uuid` : "";
    const countParams = jobId ? [jobId] : [];

    const [summaryRes, totalRes, itemsRes] = await Promise.all([
      pool.query(
        `
        select
          count(*) filter (where status = 'pending')::int as pending_count,
          count(*) filter (where status = 'under_review')::int as under_review_count,
          count(*) filter (where status = 'resolved')::int as resolved_count,
          count(*) filter (where status = 'dismissed')::int as dismissed_count
        from public.job_reports
        ${countFilter}
        `,
        countParams,
      ),
      pool.query(
        `select count(*)::int as total from public.job_reports r ${whereSql}`,
        values,
      ),
      pool.query(
        `
        select
          r.*,
          e.title_normalized as job_title,
          j.source_status as job_source_status,
          j.visibility_status as job_visibility_status,
          (j.is_customer_eligible and c.status = 'active') as job_is_customer_eligible,
          c.id as company_id,
          c.name as company_name,
          u.name as reviewed_by_name,
          (
            select count(*)::int
            from public.job_reports r2
            where r2.job_id = r.job_id
              and r2.status in ('pending', 'under_review')
          ) as open_report_count
        from public.job_reports r
        join public.jobs j on j.id = r.job_id
        join public.job_effective_values e on e.job_id = j.id
        join public.companies c on c.id = j.company_id
        left join directapply_auth."user" u on u.id = r.reviewed_by
        ${whereSql}
        order by
          case when r.status in ('pending', 'under_review') then 0 else 1 end asc,
          r.created_at desc,
          r.id desc
        limit $${values.length + 1} offset $${values.length + 2}
        `,
        [...values, pageSize, (page - 1) * pageSize],
      ),
    ]);

    const total = Number(totalRes.rows[0]?.total ?? 0);
    const s = summaryRes.rows[0] ?? {};
    return {
      items: itemsRes.rows.map(toAdminReportItem),
      total,
      pending_count: Number(s.pending_count ?? 0),
      under_review_count: Number(s.under_review_count ?? 0),
      resolved_count: Number(s.resolved_count ?? 0),
      dismissed_count: Number(s.dismissed_count ?? 0),
      page,
      pages: Math.max(1, Math.ceil(total / pageSize)),
      page_size: pageSize,
    };
  }

  async function act(
    actorId: string,
    reportId: string,
    rawBody: unknown,
  ): Promise<AdminJobReportItem> {
    if (!uuid(reportId)) {
      throw new CustomerError(400, "INVALID_ID", "Invalid job report ID.");
    }
    const input = validateJobReportReviewInput(rawBody);
    const nextStatus =
      input.action === "start_review"
        ? "under_review"
        : input.action === "resolve"
          ? "resolved"
          : "dismissed";

    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query(
        "select set_config('directapply.actor_id', $1, true)",
        [actorId],
      );

      const { rows: existingRows } = await client.query(
        "select * from public.job_reports where id = $1 for update",
        [reportId],
      );
      const existing = existingRows[0];
      if (!existing) {
        throw new CustomerError(404, "NOT_FOUND", "Job report not found.");
      }
      if (Number(existing.version) !== input.expected_version) {
        throw new CustomerError(
          409,
          "STALE_VERSION",
          "This report changed while you were reviewing it. Reload and try again.",
        );
      }

      const notes =
        input.resolution_notes ??
        (typeof existing.resolution_notes === "string"
          ? existing.resolution_notes
          : null);

      const { rows: updatedRows } = await client.query(
        `
        update public.job_reports
        set status = $2,
            reviewed_at = clock_timestamp(),
            reviewed_by = $3,
            resolution_notes = $4
        where id = $1
        returning *
        `,
        [reportId, nextStatus, actorId, notes],
      );
      const updated = updatedRows[0];

      await client.query(
        `
        insert into public.job_activity_logs
          (job_id, actor_id, actor_type, action, changed_fields, previous_values, new_values, reason)
        values ($1, $2, 'administrator', $3, array['report_status'], $4::jsonb, $5::jsonb, $6)
        `,
        [
          existing.job_id,
          actorId,
          `report.${nextStatus}`,
          JSON.stringify({ status: existing.status, report_id: reportId }),
          JSON.stringify({ status: nextStatus, report_id: reportId }),
          notes ?? `Updated report status to ${nextStatus}`,
        ],
      );

      await adminAudit(
        client,
        actorId,
        `job_report.${nextStatus}`,
        reportId,
        { status: nextStatus, job_id: existing.job_id },
        notes ?? undefined,
        undefined,
        { status: existing.status, job_id: existing.job_id },
      );

      await client.query("commit");

      const { rows: joinedRows } = await pool.query(
        `
        select
          r.*,
          e.title_normalized as job_title,
          j.source_status as job_source_status,
          j.visibility_status as job_visibility_status,
          (j.is_customer_eligible and c.status = 'active') as job_is_customer_eligible,
          c.id as company_id,
          c.name as company_name,
          u.name as reviewed_by_name,
          (
            select count(*)::int
            from public.job_reports r2
            where r2.job_id = r.job_id
              and r2.status in ('pending', 'under_review')
          ) as open_report_count
        from public.job_reports r
        join public.jobs j on j.id = r.job_id
        join public.job_effective_values e on e.job_id = j.id
        join public.companies c on c.id = j.company_id
        left join directapply_auth."user" u on u.id = r.reviewed_by
        where r.id = $1
        `,
        [updated.id],
      );

      return toAdminReportItem(joinedRows[0]);
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }

  return { list, act };
}
