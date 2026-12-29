import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { AdminPageHeader, ErrorState, SectionCard } from "../components/Page";
import {
  BasisNote,
  InsightToolbar,
  Kpi,
  RankBars,
  TrendChart,
  basisLabels,
  formatNumber,
  insightsBase,
  previousLabel,
  useInsight,
  useInsightControls,
  type Basis,
  type Bucket,
  type PostedCoverage,
  type Range,
  type Ranked,
  type View,
} from "./charts";

/*
 * Insights: jobs per hour (Day), per day (Week, Mon–Sun) or per day of the
 * month (Month), in India time, with role and company rankings for the
 * chosen period and the most popular roles today, this week and this month.
 */

type Overview = {
  view: View;
  basis: Basis;
  offset: number;
  range: Range;
  series: Bucket[];
  totals: PostedCoverage & {
    companies: number;
    roles: number;
    without_role: number;
  };
  top_roles: (Ranked & { companies: number })[];
  top_companies: (Ranked & { roles: number })[];
};
type Popular = {
  totals: { today: number; week: number; month: number };
  today: Ranked[];
  week: Ranked[];
  month: Ranked[];
};

const periodWord: Record<View, string> = {
  day: "this day",
  week: "this week",
  month: "this month",
  year: "this year",
};

export default function InsightsPage() {
  const controls = useInsightControls();
  const [limit, setLimit] = useState(10);
  const resource = useInsight<Overview>(
    `${insightsBase}?${controls.query}&limit=${limit}`,
  );
  // A previous answer can still be on screen while the new one loads; only
  // read it with the view it was made for.
  const data =
    resource.data &&
    resource.data.view === controls.view &&
    resource.data.basis === controls.basis
      ? resource.data
      : undefined;
  const view = controls.view;
  const against = previousLabel(view, data?.range);
  const inPeriod = data?.range.is_current
    ? {
        day: "today",
        week: "this week",
        month: "this month",
        year: "this year",
      }[view]
    : periodWord[view];
  return (
    <>
      <AdminPageHeader
        title="Insights"
        description="Jobs per hour, day and month in India time, which roles have the most jobs and which companies are hiring most."
      >
        <InsightToolbar
          controls={controls}
          range={data?.range}
          className="adm-header-controls"
        />
      </AdminPageHeader>
      <BasisNote basis={controls.basis} totals={data?.totals} />
      {resource.error && (
        <ErrorState
          title="Insights unavailable"
          description={resource.error.message}
          onRetry={resource.reload}
        />
      )}
      <div className="adm-stats-grid ins-kpis">
        <Kpi
          title={`Jobs ${inPeriod}`}
          value={data?.totals.jobs}
          previous={data?.totals.previous}
          against={against}
          note={
            data
              ? `${formatNumber(data.totals.previous)} ${against}`
              : undefined
          }
        />
        <Kpi
          title={`Companies hiring ${inPeriod}`}
          value={data?.totals.companies}
          note="With at least one new job"
        />
        <Kpi
          title={`Roles with jobs ${inPeriod}`}
          value={data?.totals.roles}
          note="Roles that got at least one job"
        />
        <Kpi
          title={`Jobs without a role ${inPeriod}`}
          value={data?.totals.without_role}
          note={
            data && data.totals.jobs
              ? `${Math.round((data.totals.without_role * 100) / data.totals.jobs)}% of these jobs. Fix in Job Intelligence.`
              : "Titles that matched no role"
          }
        />
      </div>
      <SectionCard
        title={
          view === "day"
            ? "Jobs per hour"
            : view === "week"
              ? "Jobs per day, Monday to Sunday"
              : view === "year"
                ? "Jobs per month, January to December"
                : "Jobs per day of the month"
        }
        description={`India time. ${basisLabels[controls.basis]} decides which time a job counts at. Empty columns later in the period have not happened yet; a lighter column is still counting.`}
      >
        <TrendChart
          series={data?.series}
          view={view}
          label="Jobs over time"
          loading={resource.loading}
        />
      </SectionCard>
      <PopularRoles basis={controls.basis} />
      <div className="ins-grid">
        <SectionCard
          title={`Role ranking · ${inPeriod}`}
          description={`Roles with the most jobs in the period shown above. The badge compares with ${against}.`}
        >
          <RankBars
            rows={data?.top_roles}
            against={against}
            linkTo={(row) => `/admin/intelligence/roles/${row.id}`}
            empty="No jobs with a role in this period."
            meta={(row) => {
              const companies = (row as Ranked & { companies: number })
                .companies;
              return `${formatNumber(companies)} ${companies === 1 ? "company" : "companies"} hiring`;
            }}
          />
        </SectionCard>
        <SectionCard
          title={`Company ranking · ${inPeriod}`}
          description={`Companies with the most jobs in the period shown above. The badge compares with ${against}.`}
        >
          <RankBars
            rows={data?.top_companies}
            against={against}
            linkTo={(row) => `/admin/companies/${row.id}`}
            empty="No company had new jobs in this period."
            meta={(row) => {
              const roles = (row as Ranked & { roles: number }).roles;
              return `${row.website_domain ?? ""}${row.website_domain ? " · " : ""}${formatNumber(roles)} ${roles === 1 ? "role" : "roles"}`;
            }}
          />
        </SectionCard>
      </div>
      <div className="ins-toolbar ins-more">
        <p>
          Showing the top {limit}. Full sortable lists are in{" "}
          <Link className="adm-text-link" to="/admin/intelligence/role-jobs">
            Jobs by role
          </Link>{" "}
          and{" "}
          <Link className="adm-text-link" to="/admin/companies">
            Companies
          </Link>
          .
        </p>
        <div className="ins-switch" role="group" aria-label="How many to rank">
          {[10, 25, 50].map((size) => (
            <Button
              key={size}
              type="button"
              size="sm"
              variant={size === limit ? "default" : "ghost"}
              aria-pressed={size === limit}
              onClick={() => setLimit(size)}
            >
              Top {size}
            </Button>
          ))}
        </div>
      </div>
    </>
  );
}

/** Most popular roles today, this week (Mon–Sun) and this month. */
function PopularRoles({ basis }: { basis: Basis }) {
  const resource = useInsight<Popular>(
    `${insightsBase}/popular-roles?basis=${basis}&limit=10`,
  );
  const data = resource.data;
  const columns: [keyof Popular["totals"], string][] = [
    ["today", "Today"],
    ["week", "This week"],
    ["month", "This month"],
  ];
  return (
    <SectionCard
      title="Popular roles"
      description="Roles with the most jobs today, this week (Monday to Sunday) and this month, India time. The number is how many jobs each role got."
      className="ins-popular-card"
    >
      {resource.error ? (
        <ErrorState
          description={resource.error.message}
          onRetry={resource.reload}
        />
      ) : (
        <div className="ins-popular">
          {columns.map(([key, title]) => (
            <section
              key={key}
              aria-label={`Popular roles ${title.toLowerCase()}`}
            >
              <h3 className="ins-subheading">
                {title}
                {data && (
                  <span>
                    {formatNumber(data.totals[key])}{" "}
                    {data.totals[key] === 1 ? "job" : "jobs"} in total
                  </span>
                )}
              </h3>
              <RankBars
                rows={data?.[key]}
                linkTo={(row) => `/admin/intelligence/roles/${row.id}`}
                empty={`No jobs with a role ${title.toLowerCase()} yet.`}
              />
            </section>
          ))}
        </div>
      )}
    </SectionCard>
  );
}
