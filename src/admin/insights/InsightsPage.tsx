import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { AdminPageHeader, ErrorState, SectionCard } from "../components/Page";
import {
  Kpi,
  PeriodSwitch,
  RankBars,
  TrendChart,
  formatNumber,
  insightsBase,
  periodLabels,
  savedPeriod,
  windowLabels,
  type Bucket,
  type Period,
  type Ranked,
  useInsight,
} from "./charts";

/*
 * Insights: how many jobs we find over time, which roles have the most jobs
 * and which companies are hiring most. A job counts when we first found it.
 */

type Overview = {
  period: Period;
  days: number;
  series: Bucket[];
  totals: {
    jobs: number;
    previous: number;
    companies: number;
    roles: number;
    without_role: number;
  };
  top_roles: (Ranked & { companies: number })[];
  top_companies: (Ranked & { roles: number })[];
};

export default function InsightsPage() {
  const [period, setPeriod] = useState<Period>(savedPeriod);
  const [limit, setLimit] = useState(10);
  const resource = useInsight<Overview>(
    `${insightsBase}?period=${period}&limit=${limit}`,
  );
  const data = resource.data;
  const span = windowLabels[period];
  return (
    <>
      <AdminPageHeader
        title="Insights"
        description="Which roles have the most jobs, which companies are hiring most, and how that changes over time. A job counts on the day we first found it."
      />
      <div className="ins-toolbar">
        <p>
          Rankings cover the {span}, compared with the{" "}
          {span.replace("last ", "")} before. The chart shows{" "}
          {periodLabels[period].toLowerCase()} totals.
        </p>
        <PeriodSwitch value={period} onChange={setPeriod} />
      </div>
      {resource.error && (
        <ErrorState
          title="Insights unavailable"
          description={resource.error.message}
          onRetry={resource.reload}
        />
      )}
      <div className="adm-stats-grid ins-kpis">
        <Kpi
          title={`New jobs · ${span}`}
          value={data?.totals.jobs}
          previous={data?.totals.previous}
          note={
            data
              ? `${formatNumber(data.totals.previous)} in the ${span.replace("last ", "")} before`
              : undefined
          }
        />
        <Kpi
          title={`Companies hiring · ${span}`}
          value={data?.totals.companies}
          note="Companies with at least one new job"
        />
        <Kpi
          title={`Roles with jobs · ${span}`}
          value={data?.totals.roles}
          note="Roles that got at least one new job"
        />
        <Kpi
          title={`Jobs without a role · ${span}`}
          value={data?.totals.without_role}
          note={
            data && data.totals.jobs
              ? `${Math.round((data.totals.without_role * 100) / data.totals.jobs)}% of new jobs. Fix in Job Intelligence.`
              : "Jobs whose title matched no role"
          }
        />
      </div>
      <SectionCard
        title="New jobs over time"
        description="Jobs we found in each week, month or year (UTC). Weeks start on Monday. The latest bucket is still in progress."
      >
        <TrendChart
          series={data?.series}
          period={period}
          label="New jobs over time"
          loading={resource.loading}
        />
      </SectionCard>
      <div className="ins-grid">
        <SectionCard
          title="Role ranking"
          description={`Roles with the most new jobs in the ${span}. The badge compares with the period before.`}
        >
          <RankBars
            rows={data?.top_roles}
            linkTo={(row) => `/admin/intelligence/roles/${row.id}`}
            empty={`No jobs with a role in the ${span}.`}
            meta={(row) => {
              const companies = (row as Ranked & { companies: number })
                .companies;
              return `${formatNumber(companies)} ${companies === 1 ? "company" : "companies"} hiring`;
            }}
          />
        </SectionCard>
        <SectionCard
          title="Company ranking"
          description={`Companies with the most new jobs in the ${span}. The badge compares with the period before.`}
        >
          <RankBars
            rows={data?.top_companies}
            linkTo={(row) => `/admin/companies/${row.id}`}
            empty={`No company posted new jobs in the ${span}.`}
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
        <PeriodLimit value={limit} onChange={setLimit} />
      </div>
    </>
  );
}

function PeriodLimit({
  value,
  onChange,
}: {
  value: number;
  onChange: (limit: number) => void;
}) {
  return (
    <div className="ins-switch" role="group" aria-label="How many to rank">
      {[10, 25, 50].map((limit) => (
        <Button
          key={limit}
          type="button"
          size="sm"
          variant={limit === value ? "default" : "ghost"}
          aria-pressed={limit === value}
          onClick={() => onChange(limit)}
        >
          Top {limit}
        </Button>
      ))}
    </div>
  );
}
