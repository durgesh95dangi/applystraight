// SAP Career Site Builder boards (provider successfactors_site): the board
// identifier is the careers domain itself, for example "careers.ey.com".
export const careerSitePattern =
  /^(?=.{4,128}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])$/;

/** The careers domain in what an admin typed: "careers.ey.com" or any page URL on it. */
export function careerSiteHost(raw: string): string | null {
  const text = raw.trim();
  if (!text || text.length > 2048 || /[\s\\]/.test(text)) return null;
  let url: URL;
  try {
    url = new URL(
      /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : "https://" + text,
    );
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.port || url.username || url.password)
    return null;
  const host = url.hostname.toLowerCase();
  return careerSitePattern.test(host) &&
    !/\.(?:local|localhost|internal)$/.test(host)
    ? host
    : null;
}

/** How the job list was read, in the order the connector tries them. */
export type CareerSiteMethod = "sitemap" | "rss" | "search" | "json";

/** What one run found; job counts, not requests, unless named pages. */
export type CareerSiteStats = {
  method: CareerSiteMethod;
  /** Jobs in the list, all countries. */
  listed: number;
  /** Decided from the list alone (city or country in the link or row). */
  india_from_list: number;
  other_country_from_list: number;
  no_place_in_list: number;
  /** Job pages read this run, and what they said. */
  pages_read: number;
  india_from_page: number;
  other_country_from_page: number;
  unknown_from_page: number;
  gone: number;
  /** Jobs left for the next runs (time budget). */
  waiting: number;
};
