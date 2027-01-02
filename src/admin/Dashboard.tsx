import { AddIcon, NextIcon, RunIcon } from "@/components/ui/icons";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { methodStatus, providers } from "../shared/ats";
import { extractionMethods } from "../shared/extraction-methods";
import type { CompanyDashboard } from "../shared/companies";
import { companyRequest, useCompanyResource } from "./companies/api";
import { FeedbackNotice } from "./components/FeedbackNotice";
import { PeriodFilter, usePeriod } from "./components/PeriodFilter";
import { periodWords } from "../shared/period";
import {
  AdminPageHeader,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  SectionCard,
  StatusBadge,
} from "./components/Page";

/** Stat card: label and number only. info/supporting are accepted for
 * existing callers but intentionally not shown. */
export function StatCard({
  id,
  title,
  value,
  loading = false,
  to,
  linkLabel,
}: {
  id?: string;
  title: string;
  value: number | null;
  supporting?: string;
  loading?: boolean;
  info?: string;
  to?: string;
  linkLabel?: string;
}) {
  return (
    <Card className="adm-stat" id={id} data-linked={to ? "true" : undefined}>
      <div className="adm-stat-heading">
        <div className="adm-stat-title">
          <h2>
            {to ? (
              <Link to={to} aria-label={linkLabel}>
                {title}
              </Link>
            ) : (
              title
            )}
          </h2>
        </div>
      </div>
      {loading ? (
        <LoadingSkeleton className="adm-skeleton-value" />
      ) : (
        <div className="adm-stat-value">
          {value === null ? (
            <>
              <span aria-hidden="true">—</span>
              <span className="adm-sr-only">Unavailable</span>
            </>
          ) : (
            value.toLocaleString()
          )}
        </div>
      )}
    </Card>
  );
}
export type AdminActivity = {
  id: string;
  title: string;
  description?: string;
  timestamp: string;
};
export function ActivityList({ items }: { items: readonly AdminActivity[] }) {
  return items.length ? (
    <ul className="adm-activity-list">
      {items.map((item) => (
        <li key={item.id}>
          <div>
            <h3>{item.title}</h3>
            {item.description && <p>{item.description}</p>}
            <time dateTime={item.timestamp}>
              {new Date(item.timestamp).toLocaleString()}
            </time>
          </div>
        </li>
      ))}
    </ul>
  ) : (
    <EmptyState
      compact
      title="Your activity feed starts here"
      description="Company changes, imports and job updates will appear here."
    />
  );
}
const amount = (value: unknown) =>
  typeof value === "number" ? value.toLocaleString() : "—";
const stamp = (value: unknown, empty = "Not scheduled") =>
  typeof value === "string" && value ? new Date(value).toLocaleString() : empty;
const friendlyAction = (action: string) =>
  ({
    "auth.sign_in": "Signed in",
    "auth.sign_out": "Signed out",
    "job.publish": "Job published",
    "job.close": "Job closed",
    "job.reopen": "Job reopened",
    "job.manual.created": "Manual job created",
    "job.override.updated": "Job correction updated",
    "company.bulk_set_interval": "Company schedules updated",
    "company.bulk_enable_sync": "Recurring synchronization enabled",
    "company.create": "Company created",
    "company.update": "Company updated",
    "company.status": "Company status changed",
    "settings.update": "Platform settings updated",
    "user.suspend": "User suspended",
    "user.restore": "User restored",
    "user.self_deactivate": "Account closed by the customer",
  })[action] ??
  action
    .replaceAll("_", " ")
    .replaceAll(".", " ")
    .replace(/^\w/, (c) => c.toUpperCase());

export default function Dashboard() {
  // Period filter (29 Dec 2026): the cards and sections cover today, this
  // week (from Monday), this month or this year, India time.
  const { period, setPeriod } = usePeriod("dashboard");
  const words = periodWords[period],
    scoped = period !== "all";
  const resource = useCompanyResource<CompanyDashboard>(
      "/api/admin/dashboard" + (scoped ? "?period=" + period : ""),
      { keepPreviousData: true },
    ),
    data = resource.data,
    jobs = data?.jobs,
    sync = data?.synchronization;
  const [providerSyncing, setProviderSyncing] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<{
    text: string;
    role: "status" | "alert";
  } | null>(null);
  const automatic = Number(sync?.automatic_boards ?? 0);
  const schedule = !sync
    ? "Checking schedules…"
    : automatic
      ? "Company schedules enabled"
      : "No company schedules enabled";
  const activities: AdminActivity[] = [
    ...(data?.admin_activity ?? [])
      .filter((row) => row.action !== "admin.access")
      .map((row) => ({
        id: "admin-" + row.id,
        title: friendlyAction(row.action),
        description: row.actor_name,
        timestamp: row.created_at,
      })),
    ...(jobs?.recent_activity ?? []).map((row) => ({
      id: "job-" + row.id,
      title: friendlyAction("job." + row.action),
      description: row.actor_name,
      timestamp: row.created_at,
    })),
    ...(data?.extraction_activity ?? []).map((row) => ({
      id: "extract-" + row.id,
      title: row.event.endsWith("success")
        ? "Jobs extracted"
        : row.event.endsWith("partial")
          ? "Extraction needs attention"
          : "Extraction attempt failed",
      description: row.board_name ?? undefined,
      timestamp: row.created_at,
    })),
    ...(data?.recent ?? []).map((c) => ({
      id: "company-" + c.id,
      title: "Company added: " + c.name,
      description: c.website_domain,
      timestamp: c.created_at,
    })),
  ]
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, 5);
  const periodQuery = scoped ? "period=" + period : "";
  const withPeriod = (to: string) =>
    periodQuery ? to + (to.includes("?") ? "&" : "?") + periodQuery : to;
  // "Found" only for a chosen period (Durga, 29 Dec 2026: no rolling 24 hours
  // by default). For all time, Stored jobs already counts every job found.
  const metrics = [
    ...(scoped
      ? [
          {
            title: "Found " + words,
            value: jobs?.total,
            supporting:
              "Unique jobs first found " +
              words +
              " (India time), including imported and manually added jobs. Repeated imports and updates to older jobs do not increase this count.",
            to: "/admin/jobs",
            label: "View explored jobs",
          },
        ]
      : []),
    {
      title: scoped ? "Still active " + words : "Stored jobs",
      value: scoped ? jobs?.active : jobs?.total,
      supporting: jobs
        ? amount(jobs.active) +
          " jobs still active at their source; " +
          amount(jobs.draft) +
          " drafts not yet published. These counts are included in total stored jobs."
        : "All permanent job records, including drafts and unpublished jobs. Active at source means the vacancy is still available from its company.",
      to: "/admin/jobs",
      label: "Manage jobs",
    },
    {
      title: scoped ? "Published " + words : "Published",
      value: jobs?.published,
      supporting: jobs
        ? amount(jobs.customer_eligible) +
          " eligible for customers. Published jobs appear to customers only when company, source status and required fields also meet publication rules."
        : "Jobs published on the platform",
      to: "/admin/jobs?view=published",
      label: "View published jobs",
    },
    {
      title: scoped ? "Needs review " + words : "Needs review",
      value: jobs?.needs_review,
      supporting:
        "Jobs flagged by data quality checks or conflicts between source updates and administrator corrections. Review flags may describe optional missing information; blocking issues prevent publication.",
      to: "/admin/jobs?view=review",
      label: "Review jobs",
    },
    {
      title: scoped ? "Companies added " + words : "Companies",
      value: scoped ? data?.summary.added_in_period : data?.summary.total,
      supporting: data
        ? amount(data.summary.active) +
          " active companies; " +
          amount(data.boards.summary.connected) +
          " connected ATS boards (their latest fetch worked)."
        : "Registered companies and sources",
      to: "/admin/companies",
      label: "Manage companies",
    },
  ];
  const fresh =
    data?.operations.sampled_at &&
    Date.now() - Date.parse(data.operations.sampled_at) < 120000;
  const health = fresh
    ? (data.operations.monitoring?.overall ?? "Unknown")
    : "Unknown";
  async function runProviderSync(providerId: string, providerLabel: string) {
    if (providerSyncing) return;
    setProviderSyncing(providerId);
    setSyncNotice(null);
    try {
      const result = await companyRequest<{
        boards: number;
        companies: number;
      }>(`/api/admin/sync/providers/${providerId}/run`, { method: "POST" });
      setSyncNotice({
        role: "status",
        text: `Queued ${result.boards.toLocaleString()} ${providerLabel} board(s) across ${result.companies.toLocaleString()} active companies. The worker will process them in the background.`,
      });
      resource.reload();
    } catch (error) {
      setSyncNotice({ role: "alert", text: (error as Error).message });
    } finally {
      setProviderSyncing(null);
    }
  }
  return (
    <>
      <AdminPageHeader title="Dashboard" description="">
        <div className="cmp-actions adm-header-controls">
          <PeriodFilter
            period={period}
            onChange={setPeriod}
            label="Show dashboard for"
          />
          <Button asChild variant="outline">
            <Link to="/admin/companies/new">
              <AddIcon />
              Add Company
            </Link>
          </Button>
          <Button asChild>
            <Link to="/admin/companies/import">Import Companies</Link>
          </Button>
        </div>
      </AdminPageHeader>
      {syncNotice && (
        <FeedbackNotice role={syncNotice.role}>
          {syncNotice.text}
        </FeedbackNotice>
      )}
      {resource.error && (
        <ErrorState
          title="Dashboard unavailable"
          description={resource.error.message}
          onRetry={resource.reload}
        />
      )}
      <div className="adm-stats-grid adm-dashboard-metrics">
        {metrics.map((metric, index) => (
          <StatCard
            key={metric.title}
            id={"dashboard-metric-" + index}
            title={metric.title}
            value={metric.value ?? null}
            info={metric.supporting}
            to={withPeriod(metric.to)}
            linkLabel={metric.label}
            loading={resource.loading}
          />
        ))}
      </div>
      <div className="adm-overview-strip">
        <span>
          Last successful sync{" "}
          <strong>{stamp(sync?.last_success_at, "No successful runs")}</strong>
        </span>
        <span>
          Newly discovered today{" "}
          <strong>{amount(jobs?.discovered_today)}</strong>
        </span>
        <span>
          Last observation{" "}
          <strong>
            {stamp(data?.operations.sampled_at, "No observation")}
          </strong>
        </span>
      </div>
      <div className="adm-dashboard-workgrid">
        <SectionCard
          title="Synchronization"
          description="Company schedules fetch, normalize and import jobs at each company’s configured daily times. Running tasks are processing now; pending tasks are waiting; failed today counts unsuccessful runs."
          action={
            <Link className="adm-text-link" to="/admin/sync">
              View synchronization
            </Link>
          }
        >
          <div className="adm-schedule-state">
            <span
              className={
                "adm-state-dot " + (automatic > 0 ? "adm-state-on" : "")
              }
              aria-hidden="true"
            />
            <div>
              <strong>{schedule}</strong>
              <p>
                {automatic === 0
                  ? "Enable a recurring schedule within a company."
                  : "Companies refresh at their configured daily times."}
              </p>
            </div>
            <Link className="adm-text-link" to="/admin/companies">
              Configure
            </Link>
          </div>
          <dl className="adm-inline-facts">
            <div>
              <dt>Automatic boards</dt>
              <dd>{amount(sync?.automatic_boards)}</dd>
            </div>
            <div>
              <dt>Running</dt>
              <dd>{amount(sync?.running)}</dd>
            </div>
            <div>
              <dt>Pending</dt>
              <dd>{amount(sync?.pending)}</dd>
            </div>
            {scoped ? (
              <>
                <div>
                  <dt>Runs ok {words}</dt>
                  <dd>{amount(sync?.completed_period)}</dd>
                </div>
                <div>
                  <dt>Failed {words}</dt>
                  <dd>{amount(sync?.failed_period)}</dd>
                </div>
              </>
            ) : (
              <div>
                <dt>Failed today</dt>
                <dd>{amount(sync?.failed_today)}</dd>
              </div>
            )}
          </dl>
          <div className="adm-sync-next">
            <span>Next scheduled synchronization</span>
            <strong>{stamp(sync?.next_sync_at)}</strong>
          </div>
        </SectionCard>
        <SectionCard
          title="Needs attention"
          description="Review duplicate candidates to decide whether source records describe the same vacancy. Operational alerts highlight provider failures, queue delays and stale sources that need administrator attention."
        >
          <div className="adm-attention-list">
            <Link to="/admin/jobs/duplicates">
              <span>
                <strong>Review duplicate candidates</strong>
                <small>
                  {scoped
                    ? "Detected " + words + ", still to decide"
                    : "Compare source records before making a decision"}
                </small>
              </span>
              <b>{amount(jobs?.potential_duplicates)}</b>
              <NextIcon />
            </Link>
            <Link to="/admin/monitoring?tab=Alerts">
              <span>
                <strong>Operational alerts</strong>
                <small>
                  {scoped
                    ? "Open, and seen again " + words
                    : "Provider, queue and source freshness issues"}
                </small>
              </span>
              <b>{amount(data?.operations.open_alerts)}</b>
              <NextIcon />
            </Link>
            <Link to="/admin/jobs/reports?status=pending">
              <span>
                <strong>Customer job reports</strong>
                <small>Flagged broken links or unavailable roles</small>
              </span>
              <b>{amount(data?.customer_metrics?.pending_job_reports)}</b>
              <NextIcon />
            </Link>
          </div>
          <p className="adm-dashboard-note">
            {amount(data?.operations.monitoring?.quality.summary.blocking_jobs)}{" "}
            jobs with blocking issues. Review flags can also describe optional
            missing information.
          </p>
        </SectionCard>
        <SectionCard
          title="ATS integrations"
          description="Configured boards are saved ATS sources. Verified boards have passed their connection test. Connected means the saved configuration is working; it does not mean jobs have already been imported."
          action={
            <Link className="adm-text-link" to="/admin/integrations">
              Open fetch methods
            </Link>
          }
        >
          <div className="adm-connection-list">
            {Object.values(providers).map((provider) => {
              const summary = data?.boards.providers[provider.id],
                activity = data?.boards.activity?.[provider.id];
              return (
                <div key={provider.id} className="adm-connection-row">
                  <Link
                    className="adm-connection-link"
                    to={`/admin/companies?provider=${encodeURIComponent(provider.id)}`}
                    aria-label={`View companies configured with ${provider.label}`}
                  >
                    <span
                      className={
                        "adm-provider-mark adm-provider-" + provider.id
                      }
                      aria-hidden="true"
                    >
                      {provider.label[0]}
                    </span>
                    <div>
                      <strong>{provider.label}</strong>
                      <small>
                        {extractionMethods[provider.id].status === "documented"
                          ? "Documented"
                          : "Adapter only"}{" "}
                        · {amount(activity?.companies)} companies
                      </small>
                      {!!activity?.boards && (
                        <small>
                          24h: {amount(activity.ok_24h)} ok
                          {activity.partial_24h
                            ? ` · ${amount(activity.partial_24h)} partial`
                            : ""}{" "}
                          · {amount(activity.failed_24h)} failed ·{" "}
                          {amount(activity.not_fetched_24h)} not fetched
                        </small>
                      )}
                      {scoped && data?.boards.period && (
                        <small>
                          Runs {words}:{" "}
                          {amount(data.boards.period[provider.id]?.ok ?? 0)} ok
                          ·{" "}
                          {amount(data.boards.period[provider.id]?.failed ?? 0)}{" "}
                          failed
                        </small>
                      )}
                    </div>
                    {/* One pill: the method's latest sync run, else its latest test. */}
                    <StatusBadge
                      tone={
                        summary
                          ? methodStatus(summary, activity).tone
                          : "neutral"
                      }
                    >
                      {summary
                        ? methodStatus(summary, activity).label
                        : "Unavailable"}
                    </StatusBadge>
                  </Link>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="adm-row-action-btn adm-provider-run"
                    title={`Queue all verified ${provider.label} boards`}
                    aria-label={`Start sync for all connected ${provider.label} boards`}
                    disabled={
                      providerSyncing !== null ||
                      !(
                        (summary?.verified ?? 0) +
                        (summary?.connected ?? 0) +
                        (summary?.disconnected ?? 0)
                      )
                    }
                    loading={providerSyncing === provider.id}
                    onClick={() =>
                      void runProviderSync(provider.id, provider.label)
                    }
                  >
                    <RunIcon />
                  </Button>
                </div>
              );
            })}
          </div>
        </SectionCard>
        <SectionCard
          title="Recent activity"
          description="The latest recorded company changes, job updates and imports, ordered from newest to oldest. Open the audit log for the complete history and event details."
          action={
            <Link className="adm-text-link" to="/admin/audit-logs">
              View audit log
            </Link>
          }
        >
          {resource.loading ? (
            <LoadingSkeleton className="adm-skeleton-panel" />
          ) : (
            <ActivityList items={activities} />
          )}
        </SectionCard>
      </div>
      <section className="adm-health-strip" aria-label="System health">
        <div>
          <span
            className={
              "adm-state-dot " + (health === "healthy" ? "adm-state-on" : "")
            }
            aria-hidden="true"
          />
          <strong>System health: {health}</strong>
        </div>
        <span>{amount(sync?.active_workers)} active workers</span>
        <span>{amount(data?.operations.active_imports)} active imports</span>
        <span>{amount(jobs?.active)} active source jobs</span>
        <Link className="adm-text-link" to="/admin/monitoring">
          Open monitoring
        </Link>
      </section>
      {data?.customer_metrics && (
        <SectionCard
          title="Customer engagement"
          description="Outbound application link clicks record clicks to official company sites, not completed employer applications."
          action={
            <Link className="adm-text-link" to="/admin/jobs/reports">
              Review customer reports{" "}
            </Link>
          }
        >
          <dl className="adm-inline-facts">
            <div>
              <dt>Registered customers</dt>
              <dd>{amount(data.customer_metrics.registered_customers)}</dd>
            </div>
            <div>
              <dt>Completed onboarding</dt>
              <dd>{amount(data.customer_metrics.onboarded_customers)}</dd>
            </div>
            <div>
              <dt>Outbound apply clicks (7d / total)</dt>
              <dd>
                {amount(data.customer_metrics.outbound_apply_clicks_7d)} /{" "}
                {amount(data.customer_metrics.outbound_apply_clicks)}
              </dd>
            </div>
          </dl>
          {data.customer_metrics.top_clicked_companies.length > 0 && (
            <div className="adm-dashboard-note">
              Top outbound apply-click companies:{" "}
              {data.customer_metrics.top_clicked_companies
                .map((c) => `${c.company_name} (${c.click_count})`)
                .join(" · ")}
            </div>
          )}
        </SectionCard>
      )}
      {!!jobs?.recently_published.length && (
        <SectionCard
          title="Recently published jobs"
          action={
            <Link className="adm-text-link" to="/admin/jobs?view=published">
              View published jobs
            </Link>
          }
        >
          <ul className="adm-published-list">
            {jobs.recently_published.slice(0, 3).map((job) => (
              <li key={job.id}>
                <Link className="adm-text-link" to={"/admin/jobs/" + job.id}>
                  {job.title}
                </Link>
                <time dateTime={job.published_at}>
                  {new Date(job.published_at).toLocaleString()}
                </time>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}
    </>
  );
}
