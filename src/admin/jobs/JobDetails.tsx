import { ExternalIcon } from "@/components/ui/icons";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";

import type {
  JobDetail,
  JobActivity,
  JobOverride,
} from "../../shared/job-management";
import { companyRequest, useCompanyResource } from "../companies/api";
import {
  AdminPageHeader,
  ErrorState,
  SectionCard,
  StatusBadge,
} from "../components/Page";
import { CompanyLoading, CompanyLogo } from "../companies/components";
import { ConfirmOperation, date, show } from "./JobControls";
import JobReports from "./JobReports";
import JobIntelligenceSummary from "../intelligence/JobIntelligenceSummary";
function Facts({ values }: { values: Record<string, unknown> }) {
  return (
    <dl>
      {Object.entries(values).map(([label, value]) => (
        <div key={label}>
          <dt>{label.replaceAll("_", " ")}</dt>
          <dd>{show(value)}</dd>
        </div>
      ))}
    </dl>
  );
}
function CorrectionHistory({ id }: { id: string }) {
  const [page, setPage] = useState(1),
    resource = useCompanyResource<{ items: JobOverride[] }>(
      "/api/admin/jobs/" + id + "/overrides?page=" + page,
    );
  return (
    <Collapsible>
      <CollapsibleTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className="h-auto justify-start px-0 text-left whitespace-normal"
        >
          Browse complete correction history
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        {resource.error ? (
          <ErrorState
            description={resource.error.message}
            onRetry={resource.reload}
          />
        ) : resource.loading ? (
          <CompanyLoading />
        ) : (
          resource.data?.items.map((item) => (
            <article className="job-issue" key={item.id}>
              <strong>
                {item.field_name.replaceAll("_", " ")} ·{" "}
                {item.is_active ? "Active" : "Historical"}
              </strong>
              <p>
                {item.reason} · {date(item.created_at)}
              </p>
              <Facts
                values={{
                  source_baseline: item.source_value_at_creation,
                  administrator_value: item.override_value,
                }}
              />
            </article>
          ))
        )}
        <nav className="job-pagination" aria-label="Correction history pages">
          <Button
            variant="outline"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Previous corrections
          </Button>
          <span>Page {page}</span>
          <Button
            variant="outline"
            disabled={!resource.data || resource.data.items.length < 50}
            onClick={() => setPage(page + 1)}
          >
            Next corrections
          </Button>
        </nav>
      </CollapsibleContent>
    </Collapsible>
  );
}
function Activity({ id }: { id: string }) {
  const [page, setPage] = useState(1),
    resource = useCompanyResource<{ items: JobActivity[] }>(
      "/api/admin/jobs/" + id + "/activity?page=" + page,
    );
  return (
    <>
      {resource.loading ? (
        <CompanyLoading />
      ) : resource.error ? (
        <ErrorState
          description={resource.error.message}
          onRetry={resource.reload}
        />
      ) : resource.data?.items.length ? (
        <ul className="adm-activity-list">
          {resource.data.items.map((item) => (
            <li key={item.id}>
              <div>
                <strong>{item.action}</strong>
                <p>
                  {item.actor_name} · {date(item.created_at)}
                </p>
                {item.reason && <p>{item.reason}</p>}
                <Collapsible>
                  <CollapsibleTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-auto justify-start px-0 text-left whitespace-normal"
                    >
                      Changed fields:{" "}
                      {item.changed_fields.join(", ") || "Action recorded"}
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <pre className="job-pre">
                      {JSON.stringify(
                        {
                          previous: item.previous_values,
                          next: item.new_values,
                        },
                        null,
                        2,
                      )}
                    </pre>
                  </CollapsibleContent>
                </Collapsible>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p>No activity on this page.</p>
      )}
      <nav className="job-pagination" aria-label="Job activity pages">
        <Button
          variant="outline"
          disabled={page === 1}
          onClick={() => setPage(page - 1)}
        >
          Previous activity
        </Button>
        <span>Page {page}</span>
        <Button
          variant="outline"
          disabled={!resource.data || resource.data.items.length < 50}
          onClick={() => setPage(page + 1)}
        >
          Next activity
        </Button>
      </nav>
    </>
  );
}
function SourceViewer({ id }: { id: string }) {
  const [source, setSource] = useState<unknown>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function load() {
    setBusy(true);
    try {
      setSource(await companyRequest("/api/admin/jobs/" + id + "/source"));
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p>
        Original source data is read-only and restricted to authenticated
        administrators.
      </p>
      {source ? (
        <>
          <pre className="job-pre" aria-label="Private source JSON">
            {JSON.stringify(source, null, 2)}
          </pre>
          <Button variant="outline" onClick={() => setSource(null)}>
            Close source JSON
          </Button>
        </>
      ) : (
        <Button variant="outline" disabled={busy} onClick={() => void load()}>
          {busy ? "Loading…" : "View private source JSON"}
        </Button>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
export default function JobDetails() {
  const { id } = useParams(),
    resource = useCompanyResource<JobDetail>("/api/admin/jobs/" + id),
    [notice, setNotice] = useState(""),
    [notes, setNotes] = useState<string | null>(null),
    [operation, setOperation] = useState<{
      title: string;
      path: string;
      data: Record<string, unknown>;
    } | null>(null);
  if (resource.loading) return <CompanyLoading />;
  if (resource.error)
    return (
      <ErrorState
        description={resource.error.message}
        onRetry={resource.reload}
      />
    );
  if (!resource.data) return null;
  const detail = resource.data,
    { job, effective, source } = detail;
  function act(action: string) {
    setOperation({
      title: action + " job?",
      path: "/api/admin/jobs/" + job.id + "/actions",
      data: {
        action,
        ...(action === "notes"
          ? { internal_notes: notes ?? job.internal_notes }
          : {}),
        ...(action === "block" ? { admin_blocked: !job.admin_blocked } : {}),
      },
    });
  }
  function review(issueId: string, action: "resolve" | "dismiss") {
    setOperation({
      title: action === "resolve" ? "Mark as fixed?" : "Ignore this warning?",
      path: "/api/admin/jobs/" + job.id + "/reviews/" + issueId,
      data: { action },
    });
  }
  const openIssues = detail.issues.filter((issue) => issue.status === "open"),
    requirements = [
      ...job.publication_errors,
      ...(job.company_status !== "active"
        ? ["The company must be active."]
        : []),
    ],
    canPublish =
      !requirements.length &&
      !openIssues.some((issue) => issue.severity === "blocking"),
    showChecklist =
      openIssues.length > 0 ||
      requirements.length > 0 ||
      (job.visibility_status !== "published" && job.source_status !== "closed"),
    ready =
      canPublish &&
      openIssues.length === 0 &&
      job.visibility_status !== "published";
  const fields = {
    effective_title: effective.title_normalized,
    normalized_role: effective.normalized_role,
    job_category: effective.job_category,
    seniority: effective.seniority_level,
    departments: effective.departments_normalized,
    teams: effective.teams_normalized,
    employment_type: effective.employment_type,
    contract_type: effective.contract_type,
    working_hours: effective.working_hours_type,
    workplace: effective.workplace_type,
    remote_eligibility: effective.remote_eligibility,
    eligible_countries: effective.remote_eligible_countries,
    eligible_regions: effective.remote_eligible_regions,
    locations: effective.locations,
    salary_ranges: effective.salary_ranges,
    source_job_url: effective.source_job_url,
    application_url: effective.apply_url,
  };
  return (
    <div className="job-details">
      <AdminPageHeader
        title={effective.title_normalized}
        description={job.company_name + " · " + job.source_provider}
      >
        <CompanyLogo name={job.company_name} />
      </AdminPageHeader>
      <Link
        className="adm-text-link"
        to={job.needs_review ? "/admin/jobs?view=review" : "/admin/jobs"}
      >
        {job.needs_review ? "Back to Needs review" : "Back to Jobs"}
      </Link>
      <JobIntelligenceSummary id={job.id} />
      <div className="job-summary">
        <StatusBadge>{job.source_status}</StatusBadge>
        <StatusBadge>{job.visibility_status}</StatusBadge>
        <span>
          {job.normalization_status} · Quality {job.data_quality_score}/100
        </span>
        <strong>
          {job.is_customer_eligible
            ? "Customer eligible"
            : "Not customer eligible"}
        </strong>
        {job.duplicate_suppressed && (
          <span>
            Duplicate Suppressed ·{" "}
            <Link to={"/admin/jobs/" + job.canonical_job_id}>
              Canonical job
            </Link>
          </span>
        )}
        {job.has_overrides && (
          <span>
            Overridden
            {job.override_conflicts ? " · Source changes need review" : ""}
          </span>
        )}
      </div>
      <div className="cmp-actions">
        {effective.source_job_url && (
          <a
            className="adm-text-link"
            href={effective.source_job_url}
            target="_blank"
            rel="noopener noreferrer"
          >
            Original posting <ExternalIcon size="sm" />
          </a>
        )}
        {effective.apply_url && (
          <a
            className="adm-text-link"
            href={effective.apply_url}
            target="_blank"
            rel="noopener noreferrer"
          >
            Official application <ExternalIcon size="sm" />
          </a>
        )}
        <Link className="adm-text-link" to={"/admin/jobs/" + id + "/edit"}>
          Edit Job
        </Link>
        {job.visibility_status === "published" && (
          <Button variant="outline" onClick={() => act("unpublish")}>
            Unpublish Job
          </Button>
        )}
        {job.visibility_status !== "hidden" ? (
          <Button variant="outline" onClick={() => act("hide")}>
            Hide Job
          </Button>
        ) : (
          <Button variant="outline" onClick={() => act("restore")}>
            Restore to Draft
          </Button>
        )}
        {job.source_provider === "manual" && (
          <Button
            variant="outline"
            onClick={() =>
              act(job.source_status === "closed" ? "reopen" : "close")
            }
          >
            {job.source_status === "closed"
              ? "Reopen Manual Job"
              : "Close Manual Job"}
          </Button>
        )}
        <Button variant="outline" onClick={() => act("renormalize")}>
          Re-normalize Job
        </Button>
        <Link
          className="adm-text-link"
          to={"/admin/jobs/duplicates?job_id=" + id + "&status="}
        >
          Review Duplicates
        </Link>
      </div>
      {showChecklist && (
        <section className="job-review" aria-labelledby="job-review-title">
          <div className="job-review-head">
            <h2 id="job-review-title">
              {ready ? "Ready to publish" : "Review this job"}
            </h2>
            <p>
              {ready
                ? "Nothing is blocking this job. Publish it to show it to job seekers."
                : "Work through the steps below. The job can be published once nothing blocks it."}
            </p>
          </div>
          <ol className="job-review-steps">
            <li data-done={openIssues.length === 0 && !requirements.length}>
              <h3>1. Fix what’s flagged</h3>
              {openIssues.length === 0 && !requirements.length ? (
                <p>Nothing flagged.</p>
              ) : (
                <ul className="job-review-issues">
                  {requirements.map((text) => (
                    <li key={"req-" + text} data-severity="blocking">
                      <span className="job-review-chip">Blocks publishing</span>
                      <p>{text}</p>
                      {text === "The company must be active." ? (
                        <Link
                          className="adm-text-link"
                          to={"/admin/companies/" + job.company_id}
                        >
                          Open company
                        </Link>
                      ) : (
                        <Link
                          className="adm-text-link"
                          to={"/admin/jobs/" + id + "/edit"}
                        >
                          Edit job to fix
                        </Link>
                      )}
                    </li>
                  ))}
                  {openIssues.map((issue) => (
                    <li key={issue.id} data-severity={issue.severity}>
                      <span className="job-review-chip">
                        {issue.severity === "blocking"
                          ? "Blocks publishing"
                          : "Optional"}
                      </span>
                      <p>{issue.message}</p>
                      <div className="cmp-actions">
                        <Link
                          className="adm-text-link"
                          to={"/admin/jobs/" + id + "/edit"}
                        >
                          Edit job to fix
                        </Link>
                        {issue.severity === "warning" &&
                          issue.issue_key !== "override-conflict" && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => review(issue.id, "resolve")}
                              >
                                Mark as fixed
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => review(issue.id, "dismiss")}
                              >
                                Ignore
                              </Button>
                            </>
                          )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </li>
            <li data-done={job.visibility_status === "published"}>
              <h3>2. Publish</h3>
              {job.visibility_status === "published" ? (
                <p>This job is live for job seekers.</p>
              ) : job.source_status === "closed" ? (
                <p>
                  The job is closed at its source, so it can’t be published.
                </p>
              ) : (
                <>
                  <Button disabled={!canPublish} onClick={() => act("publish")}>
                    Publish Job
                  </Button>
                  {!canPublish && (
                    <p className="job-review-hint">
                      Fix the items marked “Blocks publishing” first.
                    </p>
                  )}
                </>
              )}
            </li>
          </ol>
        </section>
      )}
      {notice && (
        <p role="status" className="job-notice">
          {notice}
        </p>
      )}
      <Tabs defaultValue="overview">
        <TabsList className="job-detail-tabs" aria-label="Job details">
          {[
            ["overview", "Overview"],
            ["description", "Description"],
            ["source", "Source Data"],
            ["normalization", "Normalization"],
            ["overrides", "Administrator Overrides"],
            ["duplicates", "Duplicates"],
            ["reports", "Customer Reports"],
            ["activity", "Activity History"],
          ].map(([value, label]) => (
            <TabsTrigger key={value} value={value}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="overview">
          <SectionCard title="Effective job information">
            <Facts
              values={{
                original_title: job.title_original,
                company: job.company_name,
                ...fields,
              }}
            />
          </SectionCard>
          <SectionCard title="Dates and administration">
            <Facts
              values={{
                posted_on_career_page: date(job.source_published_at),
                source_modification: date(job.source_updated_at),
                first_discovered: date(job.first_seen_at),
                last_seen: date(job.last_seen_at),
                platform_publication: date(job.published_at),
                last_administrator_modification: date(
                  job.last_admin_modified_at,
                ),
                closed_at: date(job.closed_at),
                hidden_at: date(job.hidden_at),
                manual_source_reference: job.manual_source_reference,
                version: job.version,
              }}
            />
            <Label>
              Internal notes
              <Textarea
                rows={5}
                maxLength={10000}
                value={notes ?? job.internal_notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </Label>
            <div className="cmp-actions">
              <Button variant="outline" onClick={() => act("notes")}>
                Save internal notes
              </Button>
              <Button variant="outline" onClick={() => act("block")}>
                {job.admin_blocked
                  ? "Remove administrative block"
                  : "Administratively block job"}
              </Button>
            </div>
          </SectionCard>
          {detail.issues.some((issue) => issue.status !== "open") && (
            <SectionCard title="Review history">
              <div className="job-issues">
                {detail.issues
                  .filter((issue) => issue.status !== "open")
                  .map((issue) => (
                    <article
                      className="job-issue"
                      data-severity={issue.severity}
                      key={issue.id}
                    >
                      <strong>
                        {issue.status === "resolved" ? "Fixed" : "Ignored"}
                      </strong>
                      <p>{issue.message}</p>
                      {issue.reason && <p>Reason: {issue.reason}</p>}
                    </article>
                  ))}
              </div>
            </SectionCard>
          )}
        </TabsContent>
        <TabsContent value="description">
          <SectionCard title="Effective description">
            <div
              className="job-description"
              dangerouslySetInnerHTML={{
                __html: effective.description_html_sanitized ?? "",
              }}
            />
            {!effective.description_text && <p>Description unavailable.</p>}
            <Collapsible>
              <CollapsibleTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-auto justify-start px-0 text-left whitespace-normal"
                >
                  Plain-text preview
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <pre className="job-pre">
                  {effective.description_text ?? "Unavailable"}
                </pre>
              </CollapsibleContent>
            </Collapsible>
          </SectionCard>
          {effective.description_html_sanitized !==
            source.description_html_sanitized && (
            <SectionCard title="Normalized source description">
              <div
                className="job-description"
                dangerouslySetInnerHTML={{
                  __html: source.description_html_sanitized ?? "",
                }}
              />
              <pre className="job-pre">{source.description_text}</pre>
            </SectionCard>
          )}
        </TabsContent>
        <TabsContent value="source">
          <SectionCard
            title={
              job.source_provider === "manual"
                ? "Manual source attribution"
                : "Original ATS information"
            }
          >
            <Facts
              values={{
                provider: job.source_provider,
                board: job.board_name,
                external_job_id: job.external_job_id,
                source_internal_job_id: job.source_internal_job_id,
                requisition_id: job.requisition_id,
                ...detail.original,
                source_content_hash: job.source_content_hash,
                latest_ingestion: detail.last_ingestion?.id ?? null,
              }}
            />
            <SourceViewer id={job.id} />
          </SectionCard>
        </TabsContent>
        <TabsContent value="normalization">
          <SectionCard title="Normalized source values">
            <Facts values={source} />
            <Facts
              values={{
                rule_version: job.normalization_version,
                warnings: job.normalization_warnings,
                matched_rule_ids: job.matched_rule_ids,
                missing_fields: job.missing_fields,
                invalid_fields: job.invalid_fields,
                normalized_content_hash: job.normalized_content_hash,
              }}
            />
            <Collapsible>
              <CollapsibleTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-auto justify-start px-0 text-left whitespace-normal"
                >
                  Field provenance
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <pre className="job-pre">
                  {JSON.stringify(job.field_provenance, null, 2)}
                </pre>
              </CollapsibleContent>
            </Collapsible>
            <Button variant="outline" onClick={() => act("renormalize")}>
              Re-normalize from stored source
            </Button>
          </SectionCard>
        </TabsContent>
        <TabsContent value="overrides">
          <SectionCard
            title="Administrator Overrides"
            description="Active corrections take priority over normalized source values. Explicit null is a correction value."
          >
            <Link className="adm-text-link" to={"/admin/jobs/" + id + "/edit"}>
              Add or edit corrections
            </Link>
            {detail.overrides.map((override) => (
              <article className="job-issue" key={override.id}>
                <h3>
                  {override.field_name.replaceAll("_", " ")} ·{" "}
                  {override.is_active ? "Active" : "Historical"}
                  {override.needs_review && override.is_active
                    ? " · Source changed"
                    : ""}
                </h3>
                <p>
                  {override.reason} · {date(override.updated_at)}
                </p>
                <div
                  className="cmp-table-scroll"
                  role="region"
                  aria-label={"Correction comparison " + override.field_name}
                  tabIndex={0}
                >
                  <Table
                    containerClassName="contents"
                    className="job-comparison"
                  >
                    <TableHeader>
                      <TableRow>
                        <TableHead>Source when corrected</TableHead>
                        <TableHead>Latest normalized source</TableHead>
                        <TableHead>Administrator value</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <TableRow>
                        <TableCell>
                          {show(override.source_value_at_creation)}
                        </TableCell>
                        <TableCell>
                          {show(source[override.field_name])}
                        </TableCell>
                        <TableCell>{show(override.override_value)}</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
                {override.is_active && (
                  <div className="cmp-actions">
                    {["keep", "accept_source", "remove"].map((action) => (
                      <Button
                        key={action}
                        variant="outline"
                        onClick={() =>
                          setOperation({
                            title: action.replaceAll("_", " ") + " correction?",
                            path:
                              "/api/admin/jobs/" +
                              job.id +
                              "/overrides/" +
                              override.id,
                            data: { action },
                          })
                        }
                      >
                        {action === "keep"
                          ? "Keep override"
                          : action === "accept_source"
                            ? "Accept latest source"
                            : "Remove override"}
                      </Button>
                    ))}
                  </div>
                )}
              </article>
            ))}
            {!detail.overrides.length && <p>No administrator corrections.</p>}
            <CorrectionHistory id={job.id} />
          </SectionCard>
        </TabsContent>
        <TabsContent value="duplicates">
          <SectionCard title="Duplicate review">
            <p>
              Source records remain separate. Confirmed secondary records are
              suppressed without deletion.
            </p>
            <Link
              className="adm-text-link"
              to={"/admin/jobs/duplicates?job_id=" + id + "&status="}
            >
              Compare candidate records
            </Link>
            {job.canonical_job_id && (
              <p>
                Canonical job:{" "}
                <Link to={"/admin/jobs/" + job.canonical_job_id}>
                  {job.canonical_job_id}
                </Link>
              </p>
            )}
          </SectionCard>
        </TabsContent>
        <TabsContent value="reports">
          <JobReports jobId={job.id} />
        </TabsContent>
        <TabsContent value="activity">
          <SectionCard title="Job activity history">
            <Activity id={job.id} />
          </SectionCard>
        </TabsContent>
      </Tabs>
      {operation && (
        <ConfirmOperation
          title={operation.title}
          description="Apply this change to the current job. Source identity and first discovery are preserved. Restore returns a hidden job to draft."
          onClose={() => setOperation(null)}
          onConfirm={async (why) => {
            await companyRequest(operation.path, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                ...operation.data,
                expected_version: job.version,
                reason: why,
              }),
            });
            setNotice("Job updated successfully.");
            resource.reload();
          }}
        />
      )}
    </div>
  );
}
