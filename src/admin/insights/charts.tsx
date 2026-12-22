import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
 * Shared hiring-insight pieces, all in India time (the API buckets in
 * Asia/Kolkata): the Day / Week / Month switch, previous/next period buttons,
 * the "count by" switch, the jobs-per-hour/day column chart, ranked bars, row
 * sparklines and change badges. Colors come from theme.css through CSS
 * (currentColor), so light and dark themes both work.
 */

export type View = "day" | "week" | "month";
export type Basis = "found" | "posted";
export type Bucket = { bucket: string; jobs: number | null };
export type Ranked = {
  id: string;
  name: string;
  jobs: number;
  previous?: number;
  website_domain?: string | null;
};
export type Range = {
  start: string;
  end: string;
  is_current: boolean;
  previous_until: string;
};
export type PostedCoverage = {
  jobs: number;
  previous: number;
  with_posted_date: number;
  with_posted_time: number;
};

export const insightsBase = "/api/admin/insights";

/** Fetch, and keep the last result on screen while the next one loads. */
export function useInsight<T>(path: string) {
  const resource = useCompanyResource<T>(path);
  const [shown, setShown] = useState<T>();
  if (resource.data && shown !== resource.data) setShown(resource.data);
  return {
    ...resource,
    data: resource.data ?? shown,
    stale: !resource.data && Boolean(shown),
  };
}

const storageKey = "admin-insights-view";
export const viewLabels: Record<View, string> = {
  day: "Day",
  week: "Week",
  month: "Month",
};
export const basisLabels: Record<Basis, string> = {
  found: "Found by us",
  posted: "Posted by company",
};
function stored<T extends string>(key: string, allowed: T[], fallback: T): T {
  try {
    const value = localStorage.getItem(key) as T | null;
    if (value && allowed.includes(value)) return value;
  } catch {
    // Storage can be blocked.
  }
  return fallback;
}
function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not critical.
  }
}

/** View, period offset and count basis, with view and basis remembered. */
export function useInsightControls() {
  const [view, setView] = useState<View>(() =>
    stored<View>(storageKey, ["day", "week", "month"], "day"),
  );
  const [basis, setBasis] = useState<Basis>(() =>
    stored<Basis>(storageKey + "-basis", ["found", "posted"], "found"),
  );
  const [offset, setOffset] = useState(0);
  return {
    view,
    basis,
    offset,
    query: `view=${view}&basis=${basis}&offset=${offset}`,
    setView(next: View) {
      store(storageKey, next);
      setView(next);
      setOffset(0);
    },
    setBasis(next: Basis) {
      store(storageKey + "-basis", next);
      setBasis(next);
    },
    setOffset,
  };
}
export type InsightControls = ReturnType<typeof useInsightControls>;

export const formatNumber = (value: number) => value.toLocaleString("en-IN");

const day = (iso: string) => new Date(iso.slice(0, 10) + "T00:00:00Z");
const fmt = (iso: string, options: Intl.DateTimeFormatOptions) =>
  day(iso).toLocaleString("en-GB", { ...options, timeZone: "UTC" });

/** "Today", "Mon 15 – Sun 21 Dec 2026", "December 2026". */
export function rangeLabel(view: View, range: Range | undefined) {
  if (!range) return "";
  if (view === "day") {
    const label = fmt(range.start, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    return range.is_current ? `Today, ${label}` : label;
  }
  if (view === "week")
    return `${fmt(range.start, { weekday: "short", day: "numeric", month: "short" })} – ${fmt(range.end, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}${range.is_current ? " (this week)" : ""}`;
  return `${fmt(range.start, { month: "long", year: "numeric" })}${range.is_current ? " (this month)" : ""}`;
}

/** Short axis label for one bucket ("2026-12-22T14:00"). */
export function bucketLabel(bucket: string, view: View, long = false) {
  if (view === "day") {
    const hour = Number(bucket.slice(11, 13));
    return long
      ? `${String(hour).padStart(2, "0")}:00 – ${String(hour).padStart(2, "0")}:59`
      : String(hour).padStart(2, "0");
  }
  if (view === "week")
    return fmt(
      bucket,
      long
        ? { weekday: "long", day: "numeric", month: "long" }
        : { weekday: "short", day: "numeric" },
    );
  return long
    ? fmt(bucket, { weekday: "long", day: "numeric", month: "long" })
    : String(Number(bucket.slice(8, 10)));
}

/** What the comparison badge is measured against. */
export function previousLabel(view: View, range: Range | undefined) {
  const unit = { day: "yesterday", week: "last week", month: "last month" }[
    view
  ];
  if (!range?.is_current)
    return {
      day: "the day before",
      week: "the week before",
      month: "the month before",
    }[view];
  const time = range.previous_until.slice(11, 16);
  if (view === "day") return `yesterday until ${time}`;
  return `${unit} until the same point (${fmt(range.previous_until, { weekday: "short", day: "numeric", month: "short" })}, ${time})`;
}

function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="ins-switch" role="group" aria-label={label}>
      {(Object.keys(options) as T[]).map((key) => (
        <Button
          key={key}
          type="button"
          size="sm"
          variant={key === value ? "default" : "ghost"}
          aria-pressed={key === value}
          onClick={() => onChange(key)}
        >
          {options[key]}
        </Button>
      ))}
    </div>
  );
}

/** Day / Week / Month, previous and next period, and the count basis. */
export function InsightToolbar({
  controls,
  range,
  showBasis = true,
}: {
  controls: InsightControls;
  range: Range | undefined;
  showBasis?: boolean;
}) {
  const { view, basis, offset } = controls;
  return (
    <div className="ins-controls">
      <Segmented
        label="Show jobs by"
        options={viewLabels}
        value={view}
        onChange={controls.setView}
      />
      <div className="ins-nav" aria-live="polite">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Previous ${view}`}
          onClick={() => controls.setOffset(offset + 1)}
        >
          <ChevronLeft aria-hidden="true" />
        </Button>
        <span className="ins-nav-label">{rangeLabel(view, range)}</span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Next ${view}`}
          disabled={offset === 0}
          onClick={() => controls.setOffset(Math.max(0, offset - 1))}
        >
          <ChevronRight aria-hidden="true" />
        </Button>
        {offset > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => controls.setOffset(0)}
          >
            {view === "day" ? "Today" : `This ${view}`}
          </Button>
        )}
      </div>
      {showBasis && (
        <Segmented
          label="Count each job by"
          options={basisLabels}
          value={basis}
          onChange={controls.setBasis}
        />
      )}
    </div>
  );
}

/** Plain-language note on which date is counted, with real coverage numbers. */
export function BasisNote({
  basis,
  totals,
}: {
  basis: Basis;
  totals: PostedCoverage | undefined;
}) {
  if (basis === "found")
    return (
      <p className="ins-note">
        Counting each job at the moment our sync first found it on the career
        page (India time). Every job has this, to the minute.
        {totals && totals.jobs > 0
          ? ` For these ${formatNumber(totals.jobs)} jobs, the company gave a posted date for ${formatNumber(totals.with_posted_date)} and an exact posted time for only ${formatNumber(totals.with_posted_time)}.`
          : ""}
      </p>
    );
  const dateOnly = totals
    ? totals.with_posted_date - totals.with_posted_time
    : 0;
  return (
    <p className="ins-note">
      Counting each job on the date the company&apos;s career page says it was
      posted (India time). Jobs with no posted date use the time we found them.
      {totals && totals.jobs > 0
        ? ` Of these ${formatNumber(totals.jobs)} jobs: ${formatNumber(totals.with_posted_time)} have an exact posted time, ${formatNumber(dateOnly)} have a date only (they show at 05:30, which is midnight UTC), and ${formatNumber(totals.jobs - totals.with_posted_date)} have no posted date.`
        : ""}
    </p>
  );
}

export function Change({
  current,
  previous,
  against,
}: {
  current: number;
  previous: number | undefined;
  against?: string;
}) {
  if (previous === undefined || (!previous && !current)) return null;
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
      title={`${formatNumber(previous)} ${against ? `in ${against}` : "in the period before"}`}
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
  against,
  note,
  loading,
}: {
  title: string;
  value: number | undefined;
  previous?: number;
  against?: string;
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
            <Change current={value} previous={previous} against={against} />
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
  view,
  current,
}: {
  active?: boolean;
  payload?: { payload: Bucket }[];
  view: View;
  current?: string;
}) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div className="ins-tooltip">
      <span>{bucketLabel(point.bucket, view, true)}</span>
      <strong>
        {point.jobs === null
          ? "Not yet"
          : `${formatNumber(point.jobs)} ${point.jobs === 1 ? "job" : "jobs"}`}
      </strong>
      {point.bucket === current && <span>So far, still counting</span>}
    </div>
  );
}

/**
 * Jobs per hour (Day) or per day (Week, Month) as columns. Hours or days that
 * have not happened yet stay empty; the one in progress is drawn lighter.
 */
export function TrendChart({
  series,
  view,
  label,
  loading,
}: {
  series: Bucket[] | undefined;
  view: View;
  label: string;
  loading?: boolean;
}) {
  if (!series) return <LoadingSkeleton className="ins-chart-skeleton" />;
  const past = series.filter((point) => point.jobs !== null);
  const total = past.reduce((sum, point) => sum + (point.jobs ?? 0), 0);
  const current = past.length < series.length ? past.at(-1)?.bucket : undefined;
  const peak = past.reduce<Bucket | undefined>(
    (best, point) =>
      !best || (point.jobs ?? 0) > (best.jobs ?? 0) ? point : best,
    undefined,
  );
  const unit = view === "day" ? "hour" : "day";
  return (
    <figure className="ins-trend" aria-busy={loading}>
      <div
        className="ins-trend-plot"
        role="img"
        aria-label={`${label}. ${formatNumber(total)} jobs${peak?.jobs ? `, busiest ${unit} ${bucketLabel(peak.bucket, view, true)} with ${formatNumber(peak.jobs)}` : ""}.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={series}
            margin={{ top: 12, right: 16, bottom: 0, left: 0 }}
            barCategoryGap={view === "month" ? "18%" : "24%"}
          >
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="bucket"
              tickFormatter={(value: string) => bucketLabel(value, view)}
              tickLine={false}
              axisLine={false}
              interval={view === "week" ? 0 : "preserveStartEnd"}
              minTickGap={view === "week" ? 0 : 2}
            />
            <YAxis
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              width={44}
              tickFormatter={(value: number) => formatNumber(value)}
            />
            <Tooltip
              cursor={{ className: "ins-cursor-band" }}
              content={<TrendTooltip view={view} current={current} />}
              isAnimationActive={false}
            />
            <Bar
              dataKey="jobs"
              fill="currentColor"
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            >
              {series.map((point) => (
                <Cell
                  key={point.bucket}
                  className={
                    point.bucket === current ? "ins-bar-partial" : "ins-bar"
                  }
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <Collapsible className="ins-table-toggle">
        <CollapsibleTrigger asChild>
          <Button type="button" variant="ghost" size="sm">
            Show as table
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="ins-table-list">
          {past.map((point) => (
            <div key={point.bucket}>
              <span>{bucketLabel(point.bucket, view, true)}</span>
              <span>{formatNumber(point.jobs ?? 0)}</span>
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
  against,
}: {
  rows: Ranked[] | undefined;
  linkTo: (row: Ranked) => string;
  empty: string;
  meta?: (row: Ranked) => string;
  against?: string;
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
                <Change
                  current={row.jobs}
                  previous={row.previous}
                  against={against}
                />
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
