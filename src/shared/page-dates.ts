/**
 * The day the words on each of these pages last changed. Shown on the page as
 * "Last updated" and sent to search engines as lastmod in the sitemap. Change
 * a date only when the page's text changes.
 */
export const PAGE_UPDATED = {
  "/pricing": "2026-12-26",
  "/privacy": "2026-12-23",
  "/terms": "2026-12-26",
  "/refund-policy": "2026-12-26",
} as const;

/** "2026-12-23" gives "23 December 2026" */
export function longDate(isoDay: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${isoDay}T00:00:00Z`));
}
