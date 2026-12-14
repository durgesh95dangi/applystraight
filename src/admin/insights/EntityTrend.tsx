import { useState } from "react";
import { ErrorState, SectionCard } from "../components/Page";
import {
  Kpi,
  PeriodSwitch,
  RankBars,
  TrendChart,
  formatNumber,
  insightsBase,
  savedPeriod,
  windowLabels,
  type Bucket,
  type Period,
  type Ranked,
  useInsight,
} from "./charts";

/*
 * Hiring trend for one role (with the companies hiring most for it) or one
 * company (with the roles it hires most for). Used on Role details and
 * Company details.
 */

type RoleTrend = {
  series: Bucket[];
  totals: { jobs: number; previous: number; companies: number };
  top_companies: Ranked[];
};
type CompanyTrend = {
  series: Bucket[];
  totals: { jobs: number; previous: number; roles: number };
  top_roles: Ranked[];
};

export function HiringTrend({
  kind,
  id,
}: {
  kind: "role" | "company";
  id: string;
}) {
  const [period, setPeriod] = useState<Period>(savedPeriod);
  const path = `${insightsBase}/${kind === "role" ? "roles" : "companies"}/${encodeURIComponent(id)}?period=${period}&limit=8`;
  const resource = useInsight<RoleTrend | CompanyTrend>(path);
  const data = resource.data;
  const span = windowLabels[period];
  const ranked =
    data && ("top_companies" in data ? data.top_companies : data.top_roles);
  const spread =
    data &&
    ("companies" in data.totals ? data.totals.companies : data.totals.roles);
  return (
    <SectionCard
      title="Hiring trend"
      description={
        kind === "role"
          ? "New jobs for this role over time, and the companies hiring most for it. A job counts on the day we first found it."
          : "New jobs at this company over time, and the roles it hires most for. A job counts on the day we first found it."
      }
      action={<PeriodSwitch value={period} onChange={setPeriod} />}
      className="ins-entity"
    >
      {resource.error ? (
        <ErrorState
          description={resource.error.message}
          onRetry={resource.reload}
        />
      ) : (
        <>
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
              title={
                kind === "role"
                  ? `Companies hiring · ${span}`
                  : `Roles hiring · ${span}`
              }
              value={spread}
            />
          </div>
          <div className="ins-detail-grid">
            <TrendChart
              series={data?.series}
              period={period}
              label={
                kind === "role"
                  ? "Jobs for this role over time"
                  : "Jobs at this company over time"
              }
              loading={resource.loading}
            />
            <div>
              <h3 className="ins-subheading">
                {kind === "role"
                  ? `Top companies · ${span}`
                  : `Top roles · ${span}`}
              </h3>
              <RankBars
                rows={ranked}
                linkTo={(row) =>
                  kind === "role"
                    ? `/admin/companies/${row.id}`
                    : `/admin/intelligence/roles/${row.id}`
                }
                empty={
                  kind === "role"
                    ? `No company posted this role in the ${span}.`
                    : `No jobs with a role in the ${span}.`
                }
              />
            </div>
          </div>
        </>
      )}
    </SectionCard>
  );
}
