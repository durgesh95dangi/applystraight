/*
 * Admin period filter (29 Dec 2026, Durga: "a filter … by today, this week,
 * this month, and this year … If I choose this week, then from Monday till
 * today it should show all the relevant data").
 *
 * Calendar periods in India time (Asia/Kolkata, UTC+05:30 all year, no
 * daylight saving), each running from its start to now:
 *   today → 00:00 today
 *   week  → 00:00 on Monday of this week (today, when today is Monday)
 *   month → 00:00 on the 1st of this month
 *   year  → 00:00 on 1 January
 *   all   → no limit (the default)
 * The server and the pages both use periodStart, so every page agrees.
 */
export const periods = ["all", "today", "week", "month", "year"] as const;
export type Period = (typeof periods)[number];
export const periodLabels: Record<Period, string> = {
  all: "All time",
  today: "Today",
  week: "This week",
  month: "This month",
  year: "This year",
};
/** Lower-case words for card titles: "Found this week". */
export const periodWords: Record<Period, string> = {
  all: "all time",
  today: "today",
  week: "this week",
  month: "this month",
  year: "this year",
};
const indiaOffset = 330 * 60 * 1000;

export function parsePeriod(value: string | null | undefined): Period | null {
  if (value === null || value === undefined || value === "") return "all";
  return (periods as readonly string[]).includes(value)
    ? (value as Period)
    : null;
}

/** The instant the period starts, or null for all time. */
export function periodStart(period: Period, now = new Date()): Date | null {
  if (period === "all") return null;
  // India wall-clock time, read with the UTC getters.
  const local = new Date(now.getTime() + indiaOffset);
  const year = local.getUTCFullYear(),
    month = local.getUTCMonth(),
    date = local.getUTCDate();
  const start =
    period === "today"
      ? Date.UTC(year, month, date)
      : period === "week"
        ? Date.UTC(year, month, date - ((local.getUTCDay() + 6) % 7))
        : period === "month"
          ? Date.UTC(year, month, 1)
          : Date.UTC(year, 0, 1);
  return new Date(start - indiaOffset);
}

/** "Tue 29 Dec 2026", "Mon 28 Dec – Tue 29 Dec 2026", or "" for all time. */
export function periodRangeLabel(period: Period, now = new Date()) {
  const start = periodStart(period, now);
  if (!start) return "";
  const show = (instant: Date, year: boolean) =>
    instant
      .toLocaleDateString("en-GB", {
        timeZone: "Asia/Kolkata",
        weekday: "short",
        day: "numeric",
        month: "short",
        ...(year ? { year: "numeric" } : {}),
      })
      .replace(",", "");
  const first = show(start, false),
    last = show(now, true);
  return period === "today" || show(start, true) === last
    ? last
    : `${first} – ${last}`;
}
