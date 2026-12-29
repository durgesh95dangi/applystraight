import { FeedbackNotice } from "../components/FeedbackNotice";
import { DataTable, type DataColumn } from "../components/DataTable";
import { Label } from "@/components/ui/label";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { AddIcon } from "@/components/ui/icons";
import { Button } from "../../components/ui/button";
import CompanyFilters from "./CompanyFilters";
import type {
  Company,
  CompanyList as CompanyListData,
  CompanyListItem,
} from "../../shared/companies";
import {
  AdminPageHeader,
  EmptyState,
  ErrorState,
  SectionCard,
} from "../components/Page";
import { companyRequest, useCompanyResource } from "./api";
import { CompanyBulkActions } from "./CompanyBulkActions";
import { Sparkline, useSparklines } from "../insights/charts";
import {
  HeaderSelect,
  PeriodFilter,
  usePeriod,
} from "../components/PeriodFilter";
import { periodLabels, periodWords, type Period } from "../../shared/period";
import {
  CompanyGradeBadge,
  CompanyLoading,
  CompanyLogo,
  CompanyRowActions,
  CompanyStats,
  CompanyStatusBadge,
  CompanyStatusDialog,
} from "./components";

function CompanyTable({
  items,
  onStatus,
  onSyncNow,
  syncingCompanyIds,
  selectedIds,
  onSelect,
  window: jobsWindow = "24h",
}: {
  window?: "24h" | Period;
  items: CompanyListItem[];
  onStatus: (company: Company) => void;
  onSyncNow: (company: Company) => void;
  syncingCompanyIds: string[];
  selectedIds: string[];
  onSelect: (id: string, checked: boolean) => void;
}) {
  const location = useLocation();
  const sparklines = useSparklines(
    "company",
    items.map((company) => company.id),
  );
  const windowLabel =
    "Jobs · " +
    (jobsWindow === "24h" ? "24h" : periodLabels[jobsWindow].toLowerCase());
  const columns: DataColumn<CompanyListItem>[] = [
    {
      id: "company",
      header: "Company",
      width: "auto",
      minWidth: 230,
      cell: (company) => (
        <Link
          className="cmp-company-link"
          to={`/admin/companies/${company.id}`}
          state={{ companiesReturnTo: location.pathname + location.search }}
        >
          <CompanyLogo name={company.name} />
          <strong>{company.name}</strong>
        </Link>
      ),
    },
    {
      id: "domain",
      header: "Website domain",
      kind: "identifier",
      width: 140,
      cell: (company) => company.website_domain,
    },
    {
      id: "window",
      header: windowLabel,
      headerTitle:
        jobsWindow === "24h"
          ? "Jobs first found in the last 24 hours (when we found them, not the posting date)"
          : `Jobs first found ${periodWords[jobsWindow]}, India time (when we found them, not the posting date)`,
      kind: "number",
      width: 100,
      cell: (company) => (company.jobs_in_current_window ?? 0).toLocaleString(),
    },
    {
      id: "total",
      header: "Jobs · all time",
      kind: "number",
      width: 100,
      cell: (company) => (company.total_tracked_jobs ?? 0).toLocaleString(),
    },
    {
      id: "trend",
      header: "Last 8 weeks",
      headerTitle:
        "New jobs per week for the last 8 weeks, newest on the right",
      kind: "sparkline",
      width: 100,
      cell: (company) => <Sparkline values={sparklines?.[company.id]} />,
    },
    {
      id: "grade",
      header: "Grade · score",
      headerTitle:
        "Scan grade and posting score: 3 points per new job this week, 2 for last week, 1 for the two weeks before",
      kind: "status",
      width: 100,
      cell: (company) => (
        <CompanyGradeBadge
          grade={company.grade}
          score={company.posting_score}
          pinned={company.grade_pinned}
          boosted={company.boosted}
        />
      ),
    },
    {
      id: "status",
      header: "Status",
      kind: "status",
      width: 120,
      cell: (company) => <CompanyStatusBadge status={company.status} />,
    },
    {
      id: "actions",
      header: "Actions",
      kind: "actions",
      actions: 5,
      cell: (company) => (
        <CompanyRowActions
          company={company}
          onStatus={onStatus}
          onSyncNow={onSyncNow}
          syncBusy={syncingCompanyIds.includes(company.id)}
        />
      ),
    },
  ];
  return (
    <DataTable
      label="Company records"
      caption="Companies and their registration details"
      className="cmp-company-table"
      columns={columns}
      rows={items}
      rowKey={(company) => company.id}
      selection={{
        selected: selectedIds,
        onChange: onSelect,
        label: (company) => "Select company " + company.name,
      }}
    />
  );
}
function Pagination({
  data,
  params,
  onChange,
}: {
  data: CompanyListData;
  params: URLSearchParams;
  onChange: (next: URLSearchParams) => void;
}) {
  const change = (page: number) => {
    const next = new URLSearchParams(params);
    next.set("page", String(page));
    onChange(next);
  };
  return (
    <nav className="cmp-pagination" aria-label="Company pagination">
      <p>
        {data.total
          ? `${((data.page - 1) * data.page_size + 1).toLocaleString()}–${Math.min(data.page * data.page_size, data.total).toLocaleString()} of ${data.total.toLocaleString()} matching companies`
          : "0 matching companies"}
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
              onChange(next);
            }}
          >
            {[25, 50, 100].map((size) => (
              <SelectOption key={size} value={size}>
                {size}
              </SelectOption>
            ))}
          </SelectField>
        </Label>
        <Button
          variant="outline"
          disabled={data.page <= 1}
          onClick={() => change(data.page - 1)}
        >
          Previous
        </Button>
        <span>
          Page {data.page} of {data.pages}
        </span>
        <Button
          variant="outline"
          disabled={data.page >= data.pages}
          onClick={() => change(data.page + 1)}
        >
          Next
        </Button>
      </div>
    </nav>
  );
}
export default function CompanyList() {
  const [params, setParams] = useSearchParams(),
    resource = useCompanyResource<CompanyListData>(
      `/api/admin/companies${params.size ? `?${params}` : ""}`,
      // Live search: keep the current rows on screen while the next load.
      { keepPreviousData: true },
    );
  const [selected, setSelected] = useState<Company | null>(null),
    [selectedIds, setSelectedIds] = useState<string[]>([]),
    [notice, setNotice] = useState(""),
    [noticeRole, setNoticeRole] = useState<"status" | "alert">("status"),
    [syncingCompanyIds, setSyncingCompanyIds] = useState<string[]>([]);
  async function syncCompany(company: Company) {
    if (syncingCompanyIds.includes(company.id)) return;
    setSyncingCompanyIds((current) => [...current, company.id]);
    try {
      const result = await companyRequest<{ runs: unknown[] }>(
        `/api/admin/companies/${company.id}/sync`,
        { method: "POST" },
      );
      setNoticeRole("status");
      setNotice(
        `Queued synchronization for ${company.name} across ${result.runs.length} ATS board(s).`,
      );
    } catch (error) {
      setNoticeRole("alert");
      setNotice((error as Error).message);
    } finally {
      setSyncingCompanyIds((current) =>
        current.filter((id) => id !== company.id),
      );
    }
  }
  // Period filter (29 Dec 2026): "Jobs" counts jobs found in the period,
  // "Most jobs" sorts by it, and a switch keeps only companies with jobs in it.
  const { period, setPeriod } = usePeriod("companies");
  const withJobs = params.get("with_jobs") === "yes";
  function setWithJobs(next: boolean) {
    const query = new URLSearchParams(params);
    if (next) query.set("with_jobs", "yes");
    else query.delete("with_jobs");
    query.delete("page");
    setParams(query);
  }
  const selectionScope = params.toString();
  useEffect(() => setSelectedIds([]), [selectionScope]);
  return (
    <>
      <AdminPageHeader
        title="Companies"
        description="Manage companies and their career page configurations."
      >
        <PeriodFilter
          period={period}
          onChange={setPeriod}
          label="Show companies for"
        >
          {period !== "all" && (
            <HeaderSelect
              label="Which companies"
              value={withJobs ? "with_jobs" : "all"}
              options={{
                all: "All companies",
                with_jobs: "With jobs " + periodWords[period],
              }}
              onChange={(value) => setWithJobs(value === "with_jobs")}
            />
          )}
        </PeriodFilter>
      </AdminPageHeader>
      {notice && <FeedbackNotice role={noticeRole}>{notice}</FeedbackNotice>}
      <CompanyStats
        summary={resource.data?.summary}
        loading={resource.loading}
        addedTitle={
          period === "all" ? undefined : "Added " + periodWords[period]
        }
      />
      <SectionCard
        title="Company registry"
        className="adm-desktop-list"
        action={
          <span className="adm-list-result" role="status" aria-live="polite">
            {resource.loading
              ? "Loading companies…"
              : resource.data
                ? resource.data.total.toLocaleString() + " matching companies"
                : "Companies unavailable"}
          </span>
        }
      >
        <CompanyFilters
          data={resource.data}
          params={params}
          onChange={setParams}
          actions={
            <>
              <div className="cmp-actions">
                <Button asChild variant="outline">
                  <Link to="/admin/companies/import">Import Companies</Link>
                </Button>
                <Button asChild>
                  <Link to="/admin/companies/new">
                    <AddIcon />
                    Add Company
                  </Link>
                </Button>
              </div>
            </>
          }
        />
        <CompanyBulkActions
          ids={selectedIds}
          names={Object.fromEntries(
            (resource.data?.items ?? []).map((c) => [c.id, c.name]),
          )}
          onClear={() => setSelectedIds([])}
          onDone={resource.reload}
        />
        {resource.loading ? (
          <CompanyLoading />
        ) : resource.error ? (
          <ErrorState
            description={resource.error.message}
            onRetry={resource.reload}
          />
        ) : (
          resource.data && (
            <>
              {resource.data.items.length ? (
                <CompanyTable
                  window={resource.data.jobs_window}
                  items={resource.data.items}
                  onStatus={setSelected}
                  onSyncNow={(company) => void syncCompany(company)}
                  syncingCompanyIds={syncingCompanyIds}
                  selectedIds={selectedIds}
                  onSelect={(id, checked) =>
                    setSelectedIds((previous) =>
                      checked
                        ? previous.length < 50
                          ? [...previous, id]
                          : previous
                        : previous.filter((value) => value !== id),
                    )
                  }
                />
              ) : (
                <EmptyState
                  title={
                    resource.data.summary.total
                      ? "No companies match your filters"
                      : "Start your company registry"
                  }
                  description={
                    resource.data.summary.total
                      ? "Try a different search or clear the filters."
                      : "Add a company or import a CSV to get started."
                  }
                >
                  {!resource.data.summary.total && (
                    <Link className="adm-text-link" to="/admin/companies/new">
                      Add your first company
                    </Link>
                  )}
                </EmptyState>
              )}
              <Pagination
                data={resource.data}
                params={params}
                onChange={setParams}
              />
            </>
          )
        )}
      </SectionCard>
      <CompanyStatusDialog
        key={selected?.id ?? "closed"}
        company={selected}
        onClose={() => setSelected(null)}
        onSaved={(company) => {
          setNoticeRole("status");
          setNotice(`${company.name} is now ${company.status}.`);
          resource.reload();
        }}
      />
    </>
  );
}
