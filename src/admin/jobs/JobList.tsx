import { StatusBadge } from "../components/Page";
import { providers } from "../../shared/ats";
import { Label } from "@/components/ui/label";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { DataTable } from "../components/DataTable";
import { Checkbox } from "@/components/ui/checkbox";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "../../components/ui/button";
import type {
  ManagedJobsList,
  BulkResult,
  ManagedJob,
} from "../../shared/job-management";
import { companyRequest, useCompanyResource } from "../companies/api";
import {
  AdminPageHeader,
  EmptyState,
  ErrorState,
  SectionCard,
} from "../components/Page";
import { RowActions } from "../components/RowActions";
import { CompanyLoading, CompanyLogo } from "../companies/components";
import { ConfirmOperation, JobViews, date } from "./JobControls";
import { IngestionHistory } from "./StoredJobs";
import JobFilters from "./JobFilters";
import { HeldSummary } from "./HeldSummary";
import {
  HeaderSelect,
  PeriodFilter,
  usePeriod,
} from "../components/PeriodFilter";
import { periodWords } from "../../shared/period";

// "SmartRecruiters", "SAP SuccessFactors": the method's own name, not its id.
const providerLabel = (id: string) =>
  (providers as Record<string, { label: string }>)[id]?.label ?? humanLabel(id);
const humanLabel = (value: string) =>
  value === "renormalize"
    ? "Re-normalize"
    : value
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
export default function JobList({
  company,
  review = false,
}: {
  company?: string;
  review?: boolean;
}) {
  const [params, setParams] = useSearchParams(),
    query = new URLSearchParams(params);
  query.delete("tab");
  if (company) query.set("company_id", company);
  if (review) query.set("quality", "needs_review");
  const queryString = query.toString(),
    resource = useCompanyResource<ManagedJobsList>(
      "/api/admin/jobs?" + queryString,
      { keepPreviousData: true },
    );
  const [selected, setSelected] = useState<Set<string>>(new Set()),
    [operation, setOperation] = useState<{
      action: string;
      jobs: ManagedJob[];
    } | null>(null),
    [bulkAction, setBulkAction] = useState("publish"),
    [result, setResult] = useState<BulkResult | null>(null);
  useEffect(() => setSelected(new Set()), [queryString]);
  function apply(next: URLSearchParams) {
    next.delete("tab");
    if (company) {
      next.delete("company_id");
      next.set("tab", "jobs");
    }
    setParams(next);
  }
  const inReview = review || params.get("view") === "review";
  const counts = resource.data?.summary,
    items = resource.data?.items ?? [];
  // Period filter (29 Dec 2026): jobs found by us (or posted on the career
  // page) today, this week, this month or this year, India time.
  const { period, setPeriod } = usePeriod(company ? "company-jobs" : "jobs");
  const basis = params.get("period_basis") === "posted" ? "posted" : "found";
  function setBasis(next: "found" | "posted") {
    const query = new URLSearchParams(params);
    if (next === "found") query.delete("period_basis");
    else query.set("period_basis", next);
    query.delete("page");
    setParams(query);
  }
  const inPeriod = period === "all" ? "" : " " + periodWords[period];
  // In the title row (or above the counts inside a company page).
  const periodControl = (
    <PeriodFilter period={period} onChange={setPeriod} label="Show jobs for">
      {period !== "all" && (
        <HeaderSelect
          label="Count each job by"
          value={basis}
          options={{
            found: "Found by us",
            posted: "Posted on career page",
          }}
          onChange={setBasis}
        />
      )}
    </PeriodFilter>
  );
  return (
    <>
      {!company && (
        <AdminPageHeader
          title={inReview ? "Needs review" : "Jobs"}
          description={
            inReview
              ? "These jobs have something to fix before they can go live. Open one with Review to see what's wrong and publish it."
              : "Manage permanent jobs, protect administrator corrections and review publication eligibility."
          }
        >
          {periodControl}
        </AdminPageHeader>
      )}
      {company && <div className="adm-period-row">{periodControl}</div>}
      <JobViews
        company={company}
        active={review ? "review" : (params.get("view") ?? "all")}
      />
      {!company && (inReview || params.get("view") === "drafts") && (
        <HeldSummary />
      )}
      {period !== "all" &&
        basis === "posted" &&
        !!counts?.period?.missing_posted_date && (
          <p className="adm-period-note">
            {counts.period.missing_posted_date.toLocaleString()} jobs found
            {inPeriod} have no posted date on their career page, so they are
            left out here.
          </p>
        )}
      {counts && (
        <div className="job-counts">
          {(
            [
              [
                period === "all"
                  ? "Total stored jobs"
                  : (basis === "posted" ? "Posted" : "Found") + inPeriod,
                counts.total,
                "all",
              ],
              [
                "Active source jobs" + inPeriod,
                counts.active,
                "all",
                "source_status",
                "active",
              ],
              ["Published jobs" + inPeriod, counts.published, "published"],
              ["Needs Review" + inPeriod, counts.needs_review, "review"],
            ] as [string, number, string, string?, string?][]
          ).map(([label, value, view, key, filter]) => {
            const next = new URLSearchParams({ view });
            if (company) next.set("company_id", company);
            if (key && filter) next.set(key, filter);
            if (period !== "all") next.set("period", period);
            if (period !== "all" && basis === "posted")
              next.set("period_basis", basis);
            return (
              <Link
                key={label}
                to={
                  company
                    ? `/admin/companies/${company}?tab=jobs&${next}`
                    : "/admin/jobs?" + next
                }
              >
                {label}
                <strong>{value.toLocaleString()}</strong>
              </Link>
            );
          })}
        </div>
      )}
      <SectionCard
        className="adm-desktop-list"
        title={
          company
            ? "Company jobs"
            : inReview
              ? "Jobs to review"
              : "Permanent job records"
        }
        description={
          inReview
            ? "The reason each job was flagged is shown under Data quality."
            : "Source activity and platform visibility are independent. Customer eligibility also checks the company and effective values."
        }
        action={
          <span className="adm-list-result">
            {resource.loading
              ? "Loading jobs…"
              : resource.data
                ? resource.data.total.toLocaleString() + " matching jobs"
                : "Jobs unavailable"}
          </span>
        }
      >
        <JobFilters
          params={params}
          company={company}
          review={review}
          onChange={apply}
          onRefresh={resource.reload}
        />
        {result && (
          <section className="job-notice" role="status">
            <h3>Bulk action completed</h3>
            <p>
              {result.succeeded} succeeded · {result.failed} failed / skipped
            </p>
            <ul className="job-result-list">
              {result.results.map((item) => (
                <li key={item.id}>
                  <Link to={"/admin/jobs/" + item.id}>
                    {items.find((job) => job.id === item.id)
                      ?.title_normalized || item.id}
                  </Link>
                  : {item.success ? "Completed" : item.error}
                </li>
              ))}
            </ul>
          </section>
        )}
        {selected.size > 0 && (
          <div className="job-bulk">
            <span>
              {selected.size} selected jobs on this page (maximum 50).
            </span>
            <Label>
              Bulk action
              <SelectField
                aria-label="Bulk action"
                value={bulkAction}
                onValueChange={(value) => setBulkAction(value)}
              >
                {[
                  "publish",
                  "unpublish",
                  "hide",
                  "restore",
                  "renormalize",
                  "close",
                ].map((action) => (
                  <SelectOption key={action} value={action}>
                    {humanLabel(action)}
                  </SelectOption>
                ))}
              </SelectField>
            </Label>
            <Button
              onClick={() =>
                setOperation({
                  action: bulkAction,
                  jobs: items.filter((item) => selected.has(item.id)),
                })
              }
            >
              Review selected action
            </Button>
            <Button variant="outline" onClick={() => setSelected(new Set())}>
              Clear selection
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
        ) : items.length ? (
          <DataTable
            label="Stored jobs"
            className="job-table"
            rows={items}
            rowKey={(job) => job.id}
            selection={{
              selected: [...selected],
              label: (job) => "Select " + job.title_normalized,
              disabled: (job) => !selected.has(job.id) && selected.size >= 50,
              onChange: (id, checked) =>
                setSelected((previous) => {
                  const next = new Set(previous);
                  if (checked) next.add(id);
                  else next.delete(id);
                  return next;
                }),
              header: (
                <Checkbox
                  aria-label="Select first 50 jobs on this page"
                  checked={
                    !!items.length &&
                    items.slice(0, 50).every((item) => selected.has(item.id))
                  }
                  onCheckedChange={(checked) =>
                    setSelected(
                      checked === true
                        ? new Set(items.slice(0, 50).map((item) => item.id))
                        : new Set(),
                    )
                  }
                />
              ),
            }}
            columns={[
              {
                id: "job",
                header: "Job / company",
                width: "auto",
                minWidth: 240,
                cell: (job) => (
                  <div className="job-identity">
                    <CompanyLogo name={job.company_name} />
                    <div>
                      <Link
                        className="adm-text-link"
                        to={"/admin/jobs/" + job.id}
                      >
                        <strong>{job.title_normalized}</strong>
                      </Link>
                      <p>{job.company_name}</p>
                      <small>
                        {job.has_overrides ? "Overridden · " : ""}
                        {job.duplicate_suppressed ? "Duplicate Suppressed" : ""}
                      </small>
                    </div>
                  </div>
                ),
              },
              {
                id: "locations",
                header: "Locations",
                kind: "text",
                wrap: "wrap",
                width: 150,
                cell: (job) => (
                  <>
                    {job.locations[0]
                      ? [job.locations[0].city, job.locations[0].country]
                          .filter(Boolean)
                          .join(", ") || job.locations[0].original_location
                      : "Unknown"}
                    {job.locations.length > 1 && (
                      <p>+{job.locations.length - 1} locations</p>
                    )}
                  </>
                ),
              },
              {
                id: "source",
                header: "Source",
                kind: "provider",
                wrap: "nowrap",
                width: 200,
                cell: (job) => (
                  <>
                    <StatusBadge title={providerLabel(job.source_provider)}>
                      {providerLabel(job.source_provider)}
                    </StatusBadge>
                    {job.source_status !== "active" && (
                      <StatusBadge>{humanLabel(job.source_status)}</StatusBadge>
                    )}
                  </>
                ),
              },
              {
                id: "visibility",
                header: "Visibility",
                kind: "status",
                wrap: "nowrap",
                width: 120,
                cell: (job) => (
                  <>
                    <StatusBadge>
                      {humanLabel(job.visibility_status)}
                    </StatusBadge>
                    <small title="Shown to job seekers needs: published, active source, valid details, active company and not a duplicate.">
                      {job.is_customer_eligible ? "Shown" : "Not shown"}
                    </small>
                  </>
                ),
              },
              {
                id: "quality",
                header: "Data quality",
                kind: "longText",
                width: 220,
                cell: (job) => (
                  <>
                    <span className="job-quality-line">
                      {job.needs_review ? (
                        <Link
                          className="adm-text-link"
                          to={"/admin/jobs/" + job.id}
                        >
                          Needs review
                        </Link>
                      ) : (
                        humanLabel(job.normalization_status)
                      )}{" "}
                      · {job.data_quality_score}/100
                    </span>
                    {!!job.review_issues?.length && (
                      <p
                        className="job-row-issue"
                        title={job.review_issues
                          .map((issue) => issue.message)
                          .join("\n")}
                      >
                        {job.review_issues[0].message}
                        {job.review_issues.length > 1 &&
                          ` (+${job.review_issues.length - 1} more)`}
                      </p>
                    )}
                  </>
                ),
              },
              {
                id: "actions",
                header: "Actions",
                kind: "actions",
                actions: 5,
                cell: (job) => (
                  <span className="flex items-center gap-1">
                    {/* Durga, 30 Dec 2026: unpublish any job in one click. */}
                    {job.visibility_status === "published" ? (
                      <Button
                        variant="outline"
                        size="sm"
                        title="Take this job off the site"
                        onClick={() =>
                          setOperation({ action: "unpublish", jobs: [job] })
                        }
                      >
                        Unpublish
                      </Button>
                    ) : null}
                    <RowActions
                      view={{
                        to: "/admin/jobs/" + job.id,
                        label: "Details",
                        title: "View job details",
                      }}
                      edit={{
                        to: "/admin/jobs/" + job.id + "/edit",
                        label: "Edit " + job.title_normalized,
                        title: "Edit job",
                      }}
                      remove={{
                        onClick: () =>
                          setOperation({
                            action:
                              job.visibility_status === "hidden"
                                ? "restore"
                                : "hide",
                            jobs: [job],
                          }),
                        isInactive: job.visibility_status === "hidden",
                        label:
                          (job.visibility_status === "hidden"
                            ? "Restore "
                            : "Hide ") + job.title_normalized,
                        title:
                          job.visibility_status === "hidden"
                            ? "Restore to draft"
                            : "Hide job",
                      }}
                      more={{
                        label: "Actions for " + job.title_normalized,
                        children: (
                          <>
                            {job.visibility_status !== "published" &&
                              job.source_status !== "closed" && (
                                <DropdownMenuItem
                                  className="adm-menu-item"
                                  onSelect={() =>
                                    setOperation({
                                      action: "publish",
                                      jobs: [job],
                                    })
                                  }
                                >
                                  Publish job
                                </DropdownMenuItem>
                              )}
                            {job.visibility_status === "published" && (
                              <DropdownMenuItem
                                className="adm-menu-item"
                                onSelect={() =>
                                  setOperation({
                                    action: "unpublish",
                                    jobs: [job],
                                  })
                                }
                              >
                                Unpublish job
                              </DropdownMenuItem>
                            )}
                            {job.source_provider === "manual" &&
                              job.source_status !== "closed" && (
                                <DropdownMenuItem
                                  className="adm-menu-item"
                                  onSelect={() =>
                                    setOperation({
                                      action: "close",
                                      jobs: [job],
                                    })
                                  }
                                >
                                  Close manual job
                                </DropdownMenuItem>
                              )}
                            <DropdownMenuItem
                              className="adm-menu-item"
                              onSelect={() =>
                                setOperation({
                                  action: "renormalize",
                                  jobs: [job],
                                })
                              }
                            >
                              Re-normalize job
                            </DropdownMenuItem>
                            <DropdownMenuSeparator className="adm-menu-separator" />
                            <DropdownMenuItem asChild>
                              <Link
                                className="adm-menu-item"
                                to={
                                  "/admin/jobs/duplicates?job_id=" +
                                  job.id +
                                  "&status="
                                }
                              >
                                Review duplicates
                              </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild>
                              <Link
                                className="adm-menu-item"
                                to={"/admin/companies/" + job.company_id}
                              >
                                View company
                              </Link>
                            </DropdownMenuItem>
                          </>
                        ),
                      }}
                    />
                  </span>
                ),
              },
            ]}
          />
        ) : (
          <EmptyState
            title="No stored jobs match"
            description="Import jobs, create a verified manual job, or change your filters."
          />
        )}
        {resource.data && (
          <nav className="cmp-pagination" aria-label="Stored job pages">
            <p>
              {resource.data.total
                ? `${((resource.data.page - 1) * resource.data.page_size + 1).toLocaleString()}–${Math.min(resource.data.page * resource.data.page_size, resource.data.total).toLocaleString()} of ${resource.data.total.toLocaleString()} matching jobs`
                : "0 matching jobs"}
            </p>
            <div>
              <Label className="adm-table-meta">
                Per page
                <SelectField
                  aria-label="Per page"
                  value={params.get("page_size") ?? "25"}
                  onValueChange={(value) => {
                    const next = new URLSearchParams(params);
                    next.set("page_size", value);
                    next.delete("page");
                    apply(next);
                  }}
                >
                  {[10, 25, 50, 100].map((size) => (
                    <SelectOption key={size} value={size}>
                      {size}
                    </SelectOption>
                  ))}
                </SelectField>
              </Label>
              <Button
                variant="outline"
                disabled={resource.data.page <= 1}
                onClick={() => {
                  const next = new URLSearchParams(params);
                  next.set("page", String(resource.data!.page - 1));
                  apply(next);
                }}
              >
                Previous
              </Button>
              <span>
                Page {resource.data.page} of {resource.data.pages}
              </span>
              <Button
                variant="outline"
                disabled={resource.data.page >= resource.data.pages}
                onClick={() => {
                  const next = new URLSearchParams(params);
                  next.set("page", String(resource.data!.page + 1));
                  apply(next);
                }}
              >
                Next
              </Button>
            </div>
          </nav>
        )}
        {resource.data?.last_ingestion && (
          <p>
            Last import: {resource.data.last_ingestion.status} ·{" "}
            {date(resource.data.last_ingestion.started_at)}
          </p>
        )}
      </SectionCard>
      {!company && <IngestionHistory />}
      {operation && (
        <ConfirmOperation
          title={
            operation.action +
            (operation.jobs.length === 1 ? " job?" : " selected jobs?")
          }
          description={`Apply ${operation.action} to exactly ${operation.jobs.length} selected record(s). Each job is validated independently. Ineligible records remain unchanged.`}
          onClose={() => setOperation(null)}
          onConfirm={async (why) => {
            const next = await companyRequest<BulkResult>(
              "/api/admin/jobs/bulk",
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  jobs: operation.jobs.map((job) => ({
                    id: job.id,
                    expected_version: job.version,
                  })),
                  action: operation.action,
                  reason: why,
                }),
              },
            );
            setResult(next);
            setSelected(new Set());
            resource.reload();
          }}
        />
      )}
    </>
  );
}
