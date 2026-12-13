import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  jobReportReasonLabels,
  jobReportReasons,
  jobReportStatuses,
  type AdminJobReportItem,
  type AdminJobReportsResponse,
} from "../../shared/customer-completion";
import { companyRequest, useCompanyResource } from "../companies/api";
import { CompanyLoading } from "../companies/components";
import {
  AdminPageHeader,
  EmptyState,
  ErrorState,
  SectionCard,
  StatusBadge,
} from "../components/Page";
import { ConfirmOperation, JobViews, date } from "./JobControls";

function formatReportStatus(status: string) {
  return status.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function JobReports({ jobId }: { jobId?: string }) {
  const [params, setParams] = useSearchParams();
  const query = new URLSearchParams();
  const status = jobId ? "all" : (params.get("status") ?? "pending");
  const reason = params.get("reason") ?? "";
  const page = params.get("page") ?? "1";
  if (status && status !== "all") query.set("status", status);
  if (reason && !jobId) query.set("reason", reason);
  if (jobId) query.set("job_id", jobId);
  query.set("page", page);

  const resource = useCompanyResource<AdminJobReportsResponse>(
    `/api/admin/jobs/reports?${query.toString()}`,
  );
  const [notice, setNotice] = useState("");
  const [operation, setOperation] = useState<{
    report: AdminJobReportItem;
    action: "start_review" | "resolve" | "dismiss";
  } | null>(null);

  const items = resource.data?.items ?? [];

  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("page");
    setParams(next);
  }

  return (
    <>
      {!jobId && (
        <>
          <AdminPageHeader
            title="Customer Job Reports"
            description="Review customer and guest reports flagging expired, broken, or inaccurate job listings. Submitting a report does not automatically modify jobs."
          />
          <JobViews active="reports" />
          {resource.data && (
            <div className="job-counts">
              {(
                [
                  ["Pending", resource.data.pending_count, "pending"],
                  [
                    "Under review",
                    resource.data.under_review_count,
                    "under_review",
                  ],
                  ["Resolved", resource.data.resolved_count, "resolved"],
                  ["Dismissed", resource.data.dismissed_count, "dismissed"],
                ] as const
              ).map(([label, count, targetStatus]) => (
                <Link
                  key={label}
                  to={`/admin/jobs/reports?status=${targetStatus}`}
                >
                  {label}
                  <strong>{count.toLocaleString()}</strong>
                </Link>
              ))}
            </div>
          )}
        </>
      )}

      {notice && (
        <p role="status" className="job-notice">
          {notice}
        </p>
      )}

      <SectionCard
        className="adm-desktop-list"
        title={
          jobId ? "Customer reports for this job" : "Submitted job reports"
        }
        description="Administrators may investigate reports and use standard job visibility, override, or closure controls."
        action={
          <span className="adm-list-result">
            {resource.loading
              ? "Loading reports…"
              : resource.data
                ? `${resource.data.total.toLocaleString()} reports`
                : "Reports unavailable"}
          </span>
        }
      >
        {!jobId && (
          <div className="cmp-filters">
            <Label>
              Status
              <SelectField
                aria-label="Filter reports by status"
                value={status}
                onValueChange={(val) => setFilter("status", val)}
              >
                <SelectOption value="all">All statuses</SelectOption>
                {jobReportStatuses.map((s) => (
                  <SelectOption key={s} value={s}>
                    {formatReportStatus(s)}
                  </SelectOption>
                ))}
              </SelectField>
            </Label>

            <Label>
              Reason
              <SelectField
                aria-label="Filter reports by reason"
                value={reason}
                onValueChange={(val) => setFilter("reason", val)}
              >
                <SelectOption value="">All reasons</SelectOption>
                {jobReportReasons.map((r) => (
                  <SelectOption key={r} value={r}>
                    {jobReportReasonLabels[r]}
                  </SelectOption>
                ))}
              </SelectField>
            </Label>

            <Button variant="outline" onClick={resource.reload}>
              Refresh
            </Button>
          </div>
        )}

        {resource.loading ? (
          <CompanyLoading />
        ) : resource.error ? (
          <ErrorState
            description={resource.error.message}
            onRetry={resource.reload}
          />
        ) : items.length === 0 ? (
          <EmptyState
            title="No job reports match"
            description="Customer reports on public job listings will appear here for review."
          />
        ) : (
          <div
            className="cmp-table-scroll"
            role="region"
            aria-label="Customer job reports"
            tabIndex={0}
          >
            <Table containerClassName="contents" className="cmp-table">
              <TableHeader>
                <TableRow>
                  {[
                    "Job / Company",
                    "Reason & Details",
                    "Status",
                    "Submitted",
                    "Actions",
                  ].map((label) => (
                    <TableHead key={label}>{label}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((report) => (
                  <TableRow key={report.id}>
                    <TableCell>
                      <Link
                        className="adm-text-link"
                        to={`/admin/jobs/${report.job_id}`}
                      >
                        <strong>{report.job_title}</strong>
                      </Link>
                      <p>{report.company_name}</p>
                      <small>
                        {report.job_source_status} ·{" "}
                        {report.job_visibility_status} · Open reports:{" "}
                        {report.open_report_count}
                      </small>
                    </TableCell>
                    <TableCell>
                      <strong>{jobReportReasonLabels[report.reason]}</strong>
                      {report.description && <p>{report.description}</p>}
                      {report.resolution_notes && (
                        <small>Resolution: {report.resolution_notes}</small>
                      )}
                    </TableCell>
                    <TableCell>
                      <StatusBadge>
                        {formatReportStatus(report.status)}
                      </StatusBadge>
                      <p>
                        {report.reporter_type === "customer"
                          ? "Customer"
                          : "Guest"}
                      </p>
                    </TableCell>
                    <TableCell>
                      {date(report.created_at)}
                      {report.reviewed_at && (
                        <p>
                          Reviewed {date(report.reviewed_at)}
                          {report.reviewed_by_name
                            ? ` by ${report.reviewed_by_name}`
                            : ""}
                        </p>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="cmp-actions">
                        <Button asChild variant="outline" size="sm">
                          <Link to={`/admin/jobs/${report.job_id}`}>
                            Open job
                          </Link>
                        </Button>
                        {report.status === "pending" && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setOperation({ report, action: "start_review" })
                            }
                          >
                            Mark under review
                          </Button>
                        )}
                        {(report.status === "pending" ||
                          report.status === "under_review") && (
                          <>
                            <Button
                              size="sm"
                              onClick={() =>
                                setOperation({ report, action: "resolve" })
                              }
                            >
                              Resolve
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setOperation({ report, action: "dismiss" })
                              }
                            >
                              Dismiss
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {resource.data && resource.data.pages > 1 && (
          <nav className="cmp-pagination" aria-label="Report pages">
            <Button
              variant="outline"
              disabled={resource.data.page <= 1}
              onClick={() => setFilter("page", String(resource.data!.page - 1))}
            >
              Previous
            </Button>
            <span>
              Page {resource.data.page} of {resource.data.pages}
            </span>
            <Button
              variant="outline"
              disabled={resource.data.page >= resource.data.pages}
              onClick={() => setFilter("page", String(resource.data!.page + 1))}
            >
              Next
            </Button>
          </nav>
        )}
      </SectionCard>

      {operation && (
        <ConfirmOperation
          title={`${formatReportStatus(operation.action)} report?`}
          description={`Update report status for "${operation.report.job_title}". Provide notes explaining your review outcome; an audit event will be recorded.`}
          onClose={() => setOperation(null)}
          onConfirm={async (notes) => {
            await companyRequest(
              `/api/admin/jobs/reports/${operation.report.id}/actions`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  action: operation.action,
                  expected_version: operation.report.version,
                  resolution_notes: notes,
                }),
              },
            );
            setNotice(
              `Report marked ${formatReportStatus(
                operation.action === "start_review"
                  ? "under_review"
                  : operation.action === "resolve"
                    ? "resolved"
                    : "dismissed",
              )}.`,
            );
            resource.reload();
          }}
        />
      )}
    </>
  );
}
