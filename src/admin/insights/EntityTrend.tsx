import { ErrorState, SectionCard } from "../components/Page";
import {
  BasisNote,
  InsightToolbar,
  Kpi,
  RankBars,
  TrendChart,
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
 * Hiring trend for one role (with the companies hiring most for it) or one
 * company (with the roles it hires most for), by hour, day of the week or
 * day of the month in India time. Used on Role details and Company details.
 */

type Trend = {
  view: View;
  basis: Basis;
  range: Range;
  series: Bucket[];
  totals: PostedCoverage & { companies?: number; roles?: number };
  top_companies?: Ranked[];
  top_roles?: Ranked[];
};

export function HiringTrend({
  kind,
  id,
}: {
  kind: "role" | "company";
  id: string;
}) {
  const controls = useInsightControls();
  const path = `${insightsBase}/${kind === "role" ? "roles" : "companies"}/${encodeURIComponent(id)}?${controls.query}&limit=8`;
  const resource = useInsight<Trend>(path);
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
    : {
        day: "this day",
        week: "this week",
        month: "this month",
        year: "this year",
      }[view];
  const ranked = kind === "role" ? data?.top_companies : data?.top_roles;
  const spread = kind === "role" ? data?.totals.companies : data?.totals.roles;
  return (
    <SectionCard
      title="Hiring trend"
      description={
        kind === "role"
          ? "Jobs for this role per hour, day or day of the month (India time), and the companies hiring most for it."
          : "Jobs at this company per hour, day or day of the month (India time), and the roles it hires most for."
      }
      className="ins-entity"
    >
      <InsightToolbar controls={controls} range={data?.range} />
      <BasisNote basis={controls.basis} totals={data?.totals} />
      {resource.error ? (
        <ErrorState
          description={resource.error.message}
          onRetry={resource.reload}
        />
      ) : (
        <>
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
              title={
                kind === "role"
                  ? `Companies hiring ${inPeriod}`
                  : `Roles hiring ${inPeriod}`
              }
              value={spread}
            />
          </div>
          <div className="ins-detail-grid">
            <TrendChart
              series={data?.series}
              view={view}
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
                  ? `Top companies ${inPeriod}`
                  : `Top roles ${inPeriod}`}
              </h3>
              <RankBars
                rows={ranked}
                against={against}
                linkTo={(row) =>
                  kind === "role"
                    ? `/admin/companies/${row.id}`
                    : `/admin/intelligence/roles/${row.id}`
                }
                empty={
                  kind === "role"
                    ? "No company posted this role in this period."
                    : "No jobs with a role in this period."
                }
              />
            </div>
          </div>
        </>
      )}
    </SectionCard>
  );
}
