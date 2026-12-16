import { useLiveSearch } from "@/lib/live-search";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  BriefcaseBusiness,
  CalendarDays,
  Clock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from "@/components/ui/table";
import {
  SectionCard,
  LoadingSkeleton,
  ErrorState,
  EmptyState,
} from "../components/Page";
import { StatCard } from "../Dashboard";
import { useCompanyResource } from "../companies/api";
import type { IntelligenceConfig } from "../../shared/intelligence";
import { Sparkline, useSparklines } from "../insights/charts";

/*
 * Jobs by role: how many jobs were found for each role in the last 24 hours,
 * 7 days, this month and all time, and how many are open now. Counts use
 * job_role_tags, the same role customers see. Filters live in the URL so a
 * view can be shared.
 */

type Sort =
  | "jobs_24h"
  | "jobs_7d"
  | "jobs_month"
  | "jobs_total"
  | "open_jobs"
  | "companies"
  | "name";
type Row = {
  id: string;
  name: string;
  is_enabled: boolean;
  category_id: string;
  category_name: string | null;
  jobs_24h: number;
  jobs_7d: number;
  jobs_month: number;
  jobs_total: number;
  open_jobs: number;
  companies: number;
  latest_job_at: string | null;
};
type Summary = {
  jobs_24h: number;
  jobs_7d: number;
  jobs_month: number;
  jobs_total: number;
  with_role_24h: number;
  with_role_month: number;
  with_role_total: number;
  month_start: string;
};
type Response = {
  rows: Row[];
  total: number;
  summary: Summary;
  page: number;
  page_size: number;
  sort: Sort;
  dir: "asc" | "desc";
};

const base = "/api/admin/intelligence";
const columns: [Exclude<Sort, "name">, string][] = [
  ["jobs_24h", "Last 24 hours"],
  ["jobs_7d", "Last 7 days"],
  ["jobs_month", "This month"],
  ["jobs_total", "All time"],
  ["open_jobs", "Open now"],
  ["companies", "Companies"],
];
const sortLabels: Record<Sort, string> = {
  jobs_24h: "Most jobs in the last 24 hours",
  jobs_7d: "Most jobs in the last 7 days",
  jobs_month: "Most jobs this month",
  jobs_total: "Most jobs all time",
  open_jobs: "Most open jobs now",
  companies: "Most companies hiring",
  name: "Role name, A to Z",
};
const number = (value: number) => value.toLocaleString();
const share = (part: number, whole: number) =>
  whole ? `${Math.round((part * 100) / whole)}%` : "0%";
function monthName(iso: string | undefined) {
  if (!iso) return "this month";
  return new Date(iso + "T00:00:00Z").toLocaleString("en-GB", {
    month: "long",
    timeZone: "UTC",
  });
}
function ago(iso: string | null) {
  if (!iso) return "No jobs yet";
  const hours = (Date.now() - new Date(iso).getTime()) / 3_600_000;
  if (hours < 1) return "Last job under an hour ago";
  if (hours < 48) return `Last job ${Math.floor(hours)} h ago`;
  return `Last job ${Math.floor(hours / 24)} days ago`;
}

export function RoleJobs({ config }: { config: IntelligenceConfig }) {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "",
    category = params.get("category") ?? "",
    status = params.get("status") ?? "on",
    sort = (params.get("sort") as Sort) || "jobs_24h",
    dir = params.get("dir") === "asc" ? "asc" : "desc",
    page = Math.max(1, Number(params.get("page")) || 1);

  const query = new URLSearchParams({
    q,
    category,
    status,
    sort,
    dir,
    page: String(page),
  });
  const resource = useCompanyResource<Response>(`${base}/role-jobs?${query}`);
  // Keep the last table on screen while the next one loads.
  const [shown, setShown] = useState<Response>();
  useEffect(() => {
    if (resource.data) setShown(resource.data);
  }, [resource.data]);
  const data = resource.data ?? shown;
  const sparklines = useSparklines(
    "role",
    (data?.rows ?? []).map((row) => row.id),
  );

  function update(next: Record<string, string>) {
    const merged = new URLSearchParams(params);
    for (const [key, value] of Object.entries(next)) {
      if (value) merged.set(key, value);
      else merged.delete(key);
    }
    if (!("page" in next)) merged.delete("page");
    setParams(merged, { replace: true });
  }
  // Live search: the table follows the box after a short pause in typing.
  const {
    draft: text,
    setDraft: setText,
    commitNow,
  } = useLiveSearch(q, (value) => update({ q: value }));

  function sortBy(key: Sort) {
    const nextDir =
      key === sort
        ? dir === "desc"
          ? "asc"
          : "desc"
        : key === "name"
          ? "asc"
          : "desc";
    update({ sort: key, dir: nextDir });
  }

  const categories = [...config.categories].sort((a, b) =>
    String(a.name).localeCompare(String(b.name)),
  );
  const summary = data?.summary;
  const month = monthName(summary?.month_start);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  return (
    <>
      <div className="adm-stats-grid">
        <StatCard
          title="Jobs found · last 24 hours"
          value={summary?.jobs_24h ?? null}
          loading={!summary}
          icon={Clock}
          info={
            summary
              ? `${number(summary.with_role_24h)} (${share(summary.with_role_24h, summary.jobs_24h)}) have a role.`
              : undefined
          }
        />
        <StatCard
          title={`Jobs found · ${month}`}
          value={summary?.jobs_month ?? null}
          loading={!summary}
          icon={CalendarDays}
          info={
            summary
              ? `Since 1 ${month} (UTC). ${number(summary.with_role_month)} (${share(summary.with_role_month, summary.jobs_month)}) have a role.`
              : undefined
          }
        />
        <StatCard
          title="Jobs found · all time"
          value={summary?.jobs_total ?? null}
          loading={!summary}
          icon={BriefcaseBusiness}
          info={
            summary
              ? `${number(summary.with_role_total)} (${share(summary.with_role_total, summary.jobs_total)}) have a role.`
              : undefined
          }
        />
      </div>
      <SectionCard title="Jobs found per role">
        <p className="ji-help">
          Every job we find gets one role from its title. A job counts on the
          day we first found it. Click a column to sort by it, or pick a sort
          below.
        </p>
        <form
          className="ji-toolbar rj-filters"
          onSubmit={(event) => {
            event.preventDefault();
            commitNow(text);
          }}
        >
          <Label className="rj-field">
            Find a role
            <Input
              type="search"
              value={text}
              placeholder="e.g. designer"
              onChange={(event) => setText(event.target.value)}
            />
          </Label>
          <Label className="rj-field">
            Sort by
            <SelectField
              aria-label="Sort by"
              value={`${sort}:${dir}`}
              onValueChange={(value) => {
                const [key, order] = value.split(":");
                update({ sort: key, dir: order });
              }}
            >
              {(Object.keys(sortLabels) as Sort[]).map((key) => (
                <SelectOption
                  key={key}
                  value={`${key}:${key === "name" ? "asc" : "desc"}`}
                >
                  {sortLabels[key]}
                </SelectOption>
              ))}
              {!(
                (sort === "name" && dir === "asc") ||
                (sort !== "name" && dir === "desc")
              ) && (
                <SelectOption value={`${sort}:${dir}`}>
                  {sort === "name"
                    ? "Role name, Z to A"
                    : `Fewest first: ${columns.find(([key]) => key === sort)?.[1].toLowerCase()}`}
                </SelectOption>
              )}
            </SelectField>
          </Label>
          <Label className="rj-field">
            Category
            <SelectField
              aria-label="Category"
              value={category}
              onValueChange={(value) => update({ category: value })}
            >
              <SelectOption value="">All categories</SelectOption>
              {categories.map((c) => (
                <SelectOption key={String(c.id)} value={String(c.id)}>
                  {String(c.name)}
                </SelectOption>
              ))}
            </SelectField>
          </Label>
          <Label className="rj-field">
            Roles
            <SelectField
              aria-label="Roles"
              value={status}
              onValueChange={(value) => update({ status: value })}
            >
              <SelectOption value="on">Roles that are on</SelectOption>
              <SelectOption value="off">Roles that are off</SelectOption>
              <SelectOption value="all">All roles</SelectOption>
            </SelectField>
          </Label>
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>
        {resource.error ? (
          <ErrorState
            description={resource.error.message}
            onRetry={resource.reload}
          />
        ) : !data ? (
          <LoadingSkeleton />
        ) : !data.rows.length ? (
          <EmptyState
            title="No roles match"
            description="Try another name, category or role filter."
          />
        ) : (
          <>
            <div className="rj-table" aria-busy={resource.loading}>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead
                      aria-sort={
                        sort === "name"
                          ? dir === "asc"
                            ? "ascending"
                            : "descending"
                          : undefined
                      }
                    >
                      <SortButton
                        label="Role"
                        active={sort === "name"}
                        dir={dir}
                        onClick={() => sortBy("name")}
                      />
                    </TableHead>
                    {columns.map(([key, label]) => (
                      <TableHead
                        key={key}
                        className="rj-num"
                        aria-sort={
                          sort === key
                            ? dir === "asc"
                              ? "ascending"
                              : "descending"
                            : undefined
                        }
                      >
                        <SortButton
                          label={label}
                          active={sort === key}
                          dir={dir}
                          onClick={() => sortBy(key)}
                        />
                      </TableHead>
                    ))}
                    <TableHead title="New jobs per week for the last 8 weeks, newest on the right">
                      Last 8 weeks
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.rows.map((row, index) => (
                    <TableRow key={row.id}>
                      <TableCell>
                        <div className="rj-role">
                          <span className="rj-rank">
                            {(data.page - 1) * data.page_size + index + 1}
                          </span>
                          <div>
                            <Link
                              className="adm-text-link"
                              to={`/admin/intelligence/roles/${row.id}`}
                            >
                              {row.name}
                            </Link>
                            {!row.is_enabled && (
                              <Badge variant="outline" className="rj-off">
                                Off
                              </Badge>
                            )}
                            <div className="ji-help">
                              {row.category_name ?? row.category_id} ·{" "}
                              {ago(row.latest_job_at)}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      {columns.map(([key]) => (
                        <TableCell
                          key={key}
                          className="rj-num"
                          data-active={sort === key ? "true" : undefined}
                        >
                          {number(row[key])}
                        </TableCell>
                      ))}
                      <TableCell>
                        <Sparkline values={sparklines?.[row.id]} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="ji-toolbar">
              <span>
                {number(data.total)} roles · Page {data.page} of {pages}
              </span>
              <Button
                variant="outline"
                disabled={data.page <= 1}
                onClick={() => update({ page: String(data.page - 1) })}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                disabled={data.page >= pages}
                onClick={() => update({ page: String(data.page + 1) })}
              >
                Next
              </Button>
            </div>
          </>
        )}
      </SectionCard>
    </>
  );
}

function SortButton({
  label,
  active,
  dir,
  onClick,
}: {
  label: string;
  active: boolean;
  dir: "asc" | "desc";
  onClick: () => void;
}) {
  const Icon = dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="rj-sort"
      data-active={active ? "true" : undefined}
      onClick={onClick}
    >
      {label}
      {active && <Icon aria-hidden="true" />}
    </Button>
  );
}
