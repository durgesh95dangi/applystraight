import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { LoadingSkeleton } from "../components/Page";
import { useCompanyResource } from "../companies/api";
import "./insights.css";

/*
 * Shared hiring-insight pieces: the week/month/year switch, the trend line,
 * ranked bars, a row sparkline and change badges. Colors come from theme.css
 * through CSS (currentColor), so light and dark themes both work.
 */

export type Period = "week" | "month" | "year";
export type Bucket = { bucket: string; jobs: number };
export type Ranked = {
  id: string;
  name: string;
  jobs: number;
  previous: number;
  website_domain?: string | null;
};

export const insightsBase = "/api/admin/insights";

export function useInsight<T>(path: string) {
  const resource = useCompanyResource<T>(path);
  // Keep the last result on screen while the next period loads.
  const [shown, setShown] = useState<{ path: string; data: T }>();
  if (resource.data && shown?.data !== resource.data)
    setShown({ path, data: resource.data });
  return { ...resource, data: resource.data ?? shown?.data };
}

const periodStorage = "admin-insights-period";
export const periodLabels: Record<Period, string> = {
  week: "Weekly",
  month: "Monthly",
  year: "Yearly",
};
export const windowLabels: Record<Period, string> = {
  week: "last 7 days",
  month: "last 30 days",
  year: "last 12 months",
};
export function savedPeriod(): Period {
  try {
    const value = localStorage.getItem(periodStorage);
    if (value === "week" || value === "month" || value === "year") return value;
  } catch {
    // Storage can be blocked; fall back to weekly.
  }
  return "week";
}
export function savePeriod(period: Period) {
  try {
    localStorage.setItem(periodStorage, period);
  } catch {
    // Not critical.
  }
}

export const formatNumber = (value: number) => value.toLocaleString();

export function bucketLabel(iso: string, period: Period, long = false) {
  const date = new Date(iso + "T00:00:00Z");
  if (period === "year") return String(date.getUTCFullYear());
  if (period === "month")
    return date.toLocaleString("en-GB", {
      month: long ? "long" : "short",
      year: long ? "numeric" : "2-digit",
      timeZone: "UTC",
    });
  const label = date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  return long ? `Week of ${label} ${date.getUTCFullYear()}` : label;
}

export function PeriodSwitch({
  value,
  onChange,
}: {
  value: Period;
  onChange: (period: Period) => void;
}) {
  return (
    <div className="ins-switch" role="group" aria-label="Group jobs by">
      {(Object.keys(periodLabels) as Period[]).map((period) => (
        <Button
          key={period}
          type="button"
          size="sm"
          variant={period === value ? "default" : "ghost"}
          aria-pressed={period === value}
          onClick={() => {
            savePeriod(period);
            onChange(period);
          }}
        >
          {periodLabels[period]}
        </Button>
      ))}
    </div>
  );
}

export function Change({
  current,
  previous,
}: {
  current: number;
  previous: number;
}) {
  if (!previous && !current) return null;
  const label = !previous
    ? "New"
    : current === previous
      ? "0%"
      : `${current > previous ? "+" : "−"}${Math.abs(Math.round(((current - previous) * 100) / previous))}%`;
  const direction =
    current > previous ? "up" : current < previous ? "down" : "flat";
  const Icon =
    direction === "up"
      ? ArrowUpRight
      : direction === "down"
        ? ArrowDownRight
        : ArrowRight;
  return (
    <span
      className="ins-change"
      data-direction={direction}
      title={`${formatNumber(previous)} in the period before`}
    >
      <Icon aria-hidden="true" />
      {label}
    </span>
  );
}

export function Kpi({
  title,
  value,
  previous,
  note,
  loading,
}: {
  title: string;
  value: number | undefined;
  previous?: number;
  note?: string;
  loading?: boolean;
}) {
  return (
    <Card className="adm-stat ins-kpi">
      <h2>{title}</h2>
      {loading || value === undefined ? (
        <LoadingSkeleton className="adm-skeleton-value" />
      ) : (
        <div className="ins-kpi-value">
          <span className="adm-stat-value">{formatNumber(value)}</span>
          {previous !== undefined && (
            <Change current={value} previous={previous} />
          )}
        </div>
      )}
      {note && <p>{note}</p>}
    </Card>
  );
}

function TrendTooltip({
  active,
  payload,
  period,
  last,
}: {
  active?: boolean;
  payload?: { payload: Bucket }[];
  period: Period;
  last?: string;
}) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div className="ins-tooltip">
      <span>{bucketLabel(point.bucket, period, true)}</span>
      <strong>{formatNumber(point.jobs)} jobs</strong>
      {last && point.bucket === last && <span>So far, still in progress</span>}
    </div>
  );
}

export function TrendChart({
  series,
  period,
  label,
  loading,
}: {
  series: Bucket[] | undefined;
  period: Period;
  label: string;
  loading?: boolean;
}) {
  if (!series) return <LoadingSkeleton className="ins-chart-skeleton" />;
  const total = series.reduce((sum, point) => sum + point.jobs, 0);
  // The newest bucket is still filling up: draw it dashed so a low count
  // there doesn't read as a drop.
  const points = series.map((point, index) => ({
    ...point,
    done: index < series.length - 1 ? point.jobs : null,
    partial: index >= series.length - 2 ? point.jobs : null,
  }));
  const peak = series.reduce(
    (best, point) => (point.jobs > best.jobs ? point : best),
    series[0] ?? { bucket: "", jobs: 0 },
  );
  return (
    <figure className="ins-trend" aria-busy={loading}>
      <div
        className="ins-trend-plot"
        role="img"
        aria-label={`${label}. ${formatNumber(total)} jobs in this range${peak.jobs ? `, highest ${formatNumber(peak.jobs)} in ${bucketLabel(peak.bucket, period, true)}` : ""}.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={points}
            margin={{ top: 12, right: 24, bottom: 0, left: 0 }}
          >
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="bucket"
              tickFormatter={(value: string) => bucketLabel(value, period)}
              tickLine={false}
              axisLine={false}
              interval="preserveStartEnd"
              minTickGap={16}
            />
            <YAxis
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              width={44}
              tickFormatter={(value: number) => formatNumber(value)}
            />
            <Tooltip
              cursor={{ className: "ins-cursor" }}
              content={
                <TrendTooltip period={period} last={series.at(-1)?.bucket} />
              }
              isAnimationActive={false}
            />
            <Line
              type="linear"
              dataKey="done"
              stroke="currentColor"
              strokeWidth={2}
              dot={{ r: 3, fill: "currentColor", strokeWidth: 0 }}
              activeDot={{ r: 5, fill: "currentColor", strokeWidth: 2 }}
              isAnimationActive={false}
            />
            <Line
              type="linear"
              dataKey="partial"
              stroke="currentColor"
              strokeWidth={2}
              strokeDasharray="4 4"
              dot={{ r: 3, fill: "currentColor", strokeWidth: 0 }}
              activeDot={{ r: 5, fill: "currentColor", strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <Collapsible className="ins-table-toggle">
        <CollapsibleTrigger asChild>
          <Button type="button" variant="ghost" size="sm">
            Show as table
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="ins-table-list">
          {series.map((point) => (
            <div key={point.bucket}>
              <span>{bucketLabel(point.bucket, period, true)}</span>
              <span>{formatNumber(point.jobs)}</span>
            </div>
          ))}
        </CollapsibleContent>
      </Collapsible>
    </figure>
  );
}

export function RankBars({
  rows,
  linkTo,
  empty,
  meta,
}: {
  rows: Ranked[] | undefined;
  linkTo: (row: Ranked) => string;
  empty: string;
  meta?: (row: Ranked) => string;
}) {
  if (!rows) return <LoadingSkeleton className="ins-chart-skeleton" />;
  if (!rows.length) return <p className="ins-empty">{empty}</p>;
  const max = Math.max(...rows.map((row) => row.jobs), 1);
  return (
    <ol className="ins-rank">
      {rows.map((row, index) => (
        <li key={row.id}>
          <span className="ins-rank-number">{index + 1}</span>
          <div className="ins-rank-body">
            <div className="ins-rank-line">
              <Link className="adm-text-link ins-rank-name" to={linkTo(row)}>
                {row.name}
              </Link>
              <span className="ins-rank-count">
                {formatNumber(row.jobs)}
                <Change current={row.jobs} previous={row.previous} />
              </span>
            </div>
            <svg
              className="ins-rank-track"
              aria-hidden="true"
              viewBox="0 0 100 2"
              preserveAspectRatio="none"
            >
              <rect
                className="ins-rank-bar"
                width={Math.max((row.jobs * 100) / max, 1)}
                height="2"
              />
            </svg>
            {meta && <span className="ins-rank-meta">{meta(row)}</span>}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Eight weekly counts as a tiny line, newest on the right. */
export function Sparkline({ values }: { values: number[] | undefined }) {
  if (!values?.length)
    return <span className="ins-spark ins-spark-empty" aria-hidden="true" />;
  const width = 80,
    height = 24,
    max = Math.max(...values, 1),
    step = width / Math.max(values.length - 1, 1);
  const points = values
    .map(
      (value, index) =>
        `${(index * step).toFixed(1)},${(height - 2 - (value / max) * (height - 4)).toFixed(1)}`,
    )
    .join(" ");
  const last = values[values.length - 1];
  const total = values.reduce((sum, value) => sum + value, 0);
  return (
    <span
      className="ins-spark"
      role="img"
      aria-label={`Last 8 weeks: ${values.join(", ")} jobs`}
      title={`Last 8 weeks: ${formatNumber(total)} jobs · this week ${formatNumber(last)}`}
    >
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
        <polyline points={points} />
        <circle
          cx={(values.length - 1) * step}
          cy={height - 2 - (last / max) * (height - 4)}
          r="2"
        />
      </svg>
    </span>
  );
}

/** Weekly job counts (last 8 weeks) for the rows on screen. */
export function useSparklines(kind: "role" | "company", ids: string[]) {
  const key = ids.join(",");
  const resource = useCompanyResource<{
    weeks: string[];
    series: Record<string, number[]>;
  }>(`${insightsBase}/sparklines?kind=${kind}&ids=${encodeURIComponent(key)}`);
  return resource.data?.series;
}
