import { StatusBadge } from "../components/Page";
import { Label } from "@/components/ui/label";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
        />
      )}
      <JobViews
        company={company}
        active={review ? "review" : (params.get("view") ?? "all")}
      />
      {!company && (inReview || params.get("view") === "drafts") && (
        <HeldSummary />
      )}
      {counts && (
        <div className="job-counts">
          {(
            [
              ["Total stored jobs", counts.total, "all"],
              [
                "Active source jobs",
                counts.active,
                "all",
                "source_status",
                "active",
              ],
              ["Published jobs", counts.published, "published"],
              ["Needs Review", counts.needs_review, "review"],
            ] as [string, number, string, string?, string?][]
          ).map(([label, value, view, key, filter]) => {
            const next = new URLSearchParams({ view });
            if (company) next.set("company_id", company);
            if (key && filter) next.set(key, filter);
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
          <div
            className="cmp-table-scroll"
            role="region"
            aria-label="Stored jobs"
            tabIndex={0}
          >
            <Table
              containerClassName="contents"
              className="cmp-table job-table"
            >
              <TableHeader>
                <TableRow>
                  <TableHead>
                    <Checkbox
                      aria-label="Select first 50 jobs on this page"
                      checked={
                        !!items.length &&
                        items
                          .slice(0, 50)
                          .every((item) => selected.has(item.id))
                      }
                      onCheckedChange={(checked) =>
                        setSelected(
                          checked === true
                            ? new Set(items.slice(0, 50).map((item) => item.id))
                            : new Set(),
                        )
                      }
                    />
                    <span className="adm-table-heading-label">
                      Job / company
                    </span>
                  </TableHead>
                  {[
                    "Locations",
                    "Source",
                    "Visibility",
                    "Data quality",
                    "Actions",
                  ].map((label) => (
                    <TableHead key={label} scope="col">
                      {label}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((job) => (
                  <TableRow key={job.id}>
                    <TableCell>
                      <div className="adm-selected-identity">
                        <Checkbox
                          aria-label={"Select " + job.title_normalized}
                          checked={selected.has(job.id)}
                          disabled={
                            !selected.has(job.id) && selected.size >= 50
                          }
                          onCheckedChange={(checked) =>
                            setSelected((previous) => {
                              const next = new Set(previous);
                              if (checked === true) next.add(job.id);
                              else next.delete(job.id);
                              return next;
                            })
                          }
                        />
                        <div>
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
                                {job.duplicate_suppressed
                                  ? "Duplicate Suppressed"
                                  : ""}
                              </small>
                            </div>
                          </div>
                        </div>
                      </div>
                    </TableCell>

                    <TableCell>
                      {job.locations[0]
                        ? [job.locations[0].city, job.locations[0].country]
                            .filter(Boolean)
                            .join(", ") || job.locations[0].original_location
                        : "Unknown"}
                      {job.locations.length > 1 && (
                        <p>+{job.locations.length - 1} locations</p>
                      )}
                    </TableCell>

                    <TableCell>
                      <StatusBadge>
                        {humanLabel(job.source_provider)}
                      </StatusBadge>
                      {job.source_status !== "active" && (
                        <StatusBadge>
                          {humanLabel(job.source_status)}
                        </StatusBadge>
                      )}
                    </TableCell>
                    <TableCell>
                      <StatusBadge>
                        {humanLabel(job.visibility_status)}
                      </StatusBadge>
                      <small title="Shown to job seekers needs: published, active source, valid details, active company and not a duplicate.">
                        {job.is_customer_eligible ? "Shown" : "Not shown"}
                      </small>
                    </TableCell>
                    <TableCell>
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
                    </TableCell>
                    <TableCell>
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
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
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
