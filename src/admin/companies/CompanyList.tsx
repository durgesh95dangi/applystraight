import { FeedbackNotice } from "../components/FeedbackNotice";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { Plus } from "lucide-react";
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
}: {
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
  return (
    <div
      className="cmp-table-scroll"
      role="region"
      aria-label="Company records"
      tabIndex={0}
    >
      <Table
        containerClassName="contents"
        className="cmp-table cmp-company-table"
      >
        <TableCaption className="adm-sr-only">
          Companies and their registration details
        </TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Company</TableHead>
            <TableHead scope="col">Website domain</TableHead>
            <TableHead
              scope="col"
              title="Jobs first found in the last 24 hours (when we found them, not the posting date)"
            >
              Jobs · 24h
            </TableHead>
            <TableHead scope="col">Jobs · all time</TableHead>
            <TableHead
              scope="col"
              title="New jobs per week for the last 8 weeks, newest on the right"
            >
              Last 8 weeks
            </TableHead>
            <TableHead
              scope="col"
              title="Scan grade and posting score: 3 points per new job this week, 2 for last week, 1 for the two weeks before"
            >
              Grade · score
            </TableHead>
            <TableHead scope="col">Status</TableHead>
            <TableHead scope="col">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((company) => (
            <TableRow key={company.id}>
              <TableCell>
                <div className="adm-selected-identity">
                  <Checkbox
                    aria-label={"Select company " + company.name}
                    checked={selectedIds.includes(company.id)}
                    onCheckedChange={(checked) =>
                      onSelect(company.id, checked === true)
                    }
                  />
                  <div>
                    <Link
                      className="cmp-company-link"
                      to={`/admin/companies/${company.id}`}
                      state={{
                        companiesReturnTo: location.pathname + location.search,
                      }}
                    >
                      <CompanyLogo name={company.name} />
                      <strong>{company.name}</strong>
                    </Link>
                  </div>
                </div>
              </TableCell>
              <TableCell>{company.website_domain}</TableCell>
              <TableCell className="cmp-company-count">
                {(company.jobs_in_current_window ?? 0).toLocaleString()}
              </TableCell>
              <TableCell className="cmp-company-count">
                {(company.total_tracked_jobs ?? 0).toLocaleString()}
              </TableCell>
              <TableCell>
                <Sparkline values={sparklines?.[company.id]} />
              </TableCell>
              <TableCell>
                <CompanyGradeBadge
                  grade={company.grade}
                  score={company.posting_score}
                  pinned={company.grade_pinned}
                  boosted={company.boosted}
                />
              </TableCell>
              <TableCell>
                <CompanyStatusBadge status={company.status} />
              </TableCell>

              <TableCell>
                <CompanyRowActions
                  company={company}
                  onStatus={onStatus}
                  onSyncNow={onSyncNow}
                  syncBusy={syncingCompanyIds.includes(company.id)}
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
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
  const selectionScope = params.toString();
  useEffect(() => setSelectedIds([]), [selectionScope]);
  return (
    <>
      <AdminPageHeader
        title="Companies"
        description="Manage companies and their career page configurations."
      ></AdminPageHeader>
      {notice && <FeedbackNotice role={noticeRole}>{notice}</FeedbackNotice>}
      <CompanyStats
        summary={resource.data?.summary}
        loading={resource.loading}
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
                    <Plus size={16} aria-hidden="true" />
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
