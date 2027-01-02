import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import {
  parsePeriod,
  periodLabels,
  periodRangeLabel,
  periods,
  type Period,
} from "../../shared/period";

/*
 * One period filter for admin pages (29 Dec 2026): All time, Today, This
 * week (Monday to now), This month, This year, India time. A dropdown in the
 * page title row, on the right beside the page's buttons (Durga, 29 Dec:
 * "give it as a dropdown in the title row"). The choice lives in the URL
 * (?period=week) and each page remembers its last choice in this browser.
 */
const storagePrefix = "directapply.admin.period:";

function remembered(page: string): Period {
  try {
    return parsePeriod(localStorage.getItem(storagePrefix + page)) ?? "all";
  } catch {
    return "all";
  }
}

/** The page's period from ?period=, restoring the page's last choice. */
export function usePeriod(page: string) {
  const [params, setParams] = useSearchParams();
  const fromUrl = params.get("period");
  const period = parsePeriod(fromUrl) ?? "all";
  useEffect(() => {
    if (fromUrl !== null) return;
    const last = remembered(page);
    if (last === "all") return;
    const next = new URLSearchParams(params);
    next.set("period", last);
    setParams(next, { replace: true });
    // Only when the page opens without a period (params left out on purpose).
  }, [fromUrl, page]);
  function setPeriod(next: Period) {
    try {
      localStorage.setItem(storagePrefix + page, next);
    } catch {
      /* Optional preference storage may be unavailable. */
    }
    const query = new URLSearchParams(params);
    if (next === "all") query.delete("period");
    else query.set("period", next);
    query.delete("page");
    setParams(query);
  }
  return { period, setPeriod };
}

/**
 * The period dropdown for the title row. The dates covered show in small
 * muted text under it (nothing for all time); extra controls (children) sit
 * beside it.
 */
export function PeriodFilter({
  period,
  onChange,
  label = "Show data for",
  children,
}: {
  period: Period;
  onChange: (period: Period) => void;
  label?: string;
  /** Extra controls on the same line, such as "Found by us / Posted". */
  children?: React.ReactNode;
}) {
  const range = periodRangeLabel(period);
  return (
    <div className="adm-period">
      {children}
      <div className="adm-period-field">
        <SelectField
          aria-label={label}
          title={range ? `${range}, India time` : undefined}
          className="adm-period-select"
          value={period}
          onValueChange={(value) => onChange(parsePeriod(value) ?? "all")}
        >
          {periods.map((key) => (
            <SelectOption key={key} value={key}>
              {periodLabels[key]}
            </SelectOption>
          ))}
        </SelectField>
        {range && (
          <span className="adm-period-range" aria-live="polite">
            {range}, India time
          </span>
        )}
      </div>
    </div>
  );
}

/** A small dropdown for a second choice in the title row (count basis). */
export function HeaderSelect<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Record<T, string>;
  onChange: (value: T) => void;
}) {
  return (
    <div className="adm-period-field">
      <SelectField
        aria-label={label}
        className="adm-period-select"
        value={value}
        onValueChange={(next) => onChange(next as T)}
      >
        {(Object.keys(options) as T[]).map((key) => (
          <SelectOption key={key} value={key}>
            {options[key]}
          </SelectOption>
        ))}
      </SelectField>
    </div>
  );
}
