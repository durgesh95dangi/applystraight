// Reading SAP Career Site Builder pages: the sitemap, the RSS feed and one job
// page. Pure parsing; requests are made in extraction/successfactors-site.ts.
import { DomUtils, parseDocument } from "htmlparser2";
import { publicationTimestamp } from "../normalization/values.ts";
import { placeCountry } from "./place-country.ts";

export type SiteEntry = {
  /**
   * The number in the job link. Newer sites link by requisition number and
   * language ("84085-en_US"), a different number for the same job: those are
   * stored as "req-84085" so the two kinds never mix.
   */
  id: string;
  url: string;
  /** The words of the link, still encoded. */
  slug: string;
  lastmod: string | null;
  title: string | null;
  location: string | null;
  date: string | null;
};

const entity: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};
const unescape = (text: string) =>
  text
    .replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1")
    .replace(
      /&(#x[0-9a-f]{1,6}|#\d{1,7}|amp|lt|gt|quot|apos);/gi,
      (all, name) => {
        if (name[0] !== "#") return entity[name.toLowerCase()] ?? all;
        const code = /^#x/i.test(name)
          ? parseInt(name.slice(2), 16)
          : Number(name.slice(1));
        return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
      },
    )
    .trim();
const tag = (block: string, name: string) => {
  const match = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`).exec(
    block,
  );
  return match ? unescape(match[1]) : null;
};

/** A job link on the same host: /job/{words}/{id}/ or /{brand}/job/{words}/{id}/. */
export function jobLink(raw: string, base: URL) {
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.hostname !== base.hostname || url.port)
    return null;
  const match =
    /^(?:\/[\w-]+)?\/job\/([^/]+)\/(\d{1,20})(?:-([a-z]{2}_[A-Z]{2}))?\/?$/.exec(
      url.pathname,
    );
  if (!match) return null;
  url.search = url.hash = "";
  return {
    id: match[3] ? "req-" + match[2] : match[2],
    url: url.href,
    slug: match[1],
    locale: match[3] ?? null,
  };
}

/** Every job page of a sitemap, or the sitemaps an index file points to. */
export function readSitemap(xml: string, base: URL) {
  const entries = new Map<string, SiteEntry>();
  for (const [, block] of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const link = jobLink(tag(block, "loc") ?? "", base);
    if (!link) continue;
    // The same job in several languages: the English page wins.
    if (entries.has(link.id) && !link.locale?.startsWith("en_")) continue;
    entries.set(link.id, {
      id: link.id,
      url: link.url,
      slug: link.slug,
      lastmod:
        /^\d{4}-\d{2}-\d{2}/.exec(tag(block, "lastmod") ?? "")?.[0] ?? null,
      title: null,
      location: null,
      date: null,
    });
  }
  const sitemaps = [...xml.matchAll(/<sitemap>([\s\S]*?)<\/sitemap>/g)]
    .map(([, block]) => tag(block, "loc") ?? "")
    .filter((loc) => URL.parse(loc)?.hostname === base.hostname);
  const list = [...entries.values()];
  // Many sites stamp every job with the day the file was built. That says
  // nothing about a job, so it is not used to decide what changed.
  if (new Set(list.map((entry) => entry.lastmod)).size < 2)
    for (const entry of list) entry.lastmod = null;
  return { entries: list, sitemaps };
}

/** RSS items; SAP writes the place in brackets: "Analyst (Pune, MH, IN, 411001)". */
export function readRss(xml: string, base: URL): SiteEntry[] {
  const entries = new Map<string, SiteEntry>();
  for (const [, block] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const link = jobLink(tag(block, "link") ?? "", base),
      raw = tag(block, "title");
    if (!link || !raw) continue;
    const place = /^(.*\S)\s*\(([^()]*,[^()]*)\)$/.exec(raw);
    entries.set(link.id, {
      id: link.id,
      url: link.url,
      slug: link.slug,
      lastmod: null,
      title: place ? place[1] : raw,
      location: tag(block, "g:location") ?? place?.[2] ?? null,
      date: siteDate(tag(block, "pubDate")),
    });
  }
  return [...entries.values()];
}

const months = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
/** "Fri Dec 04 02:01:00 UTC 2026", "Fri, 04 Dec 2026 02:01:00 GMT", "Dec 4, 2026", ISO. */
export function siteDate(value: string | null): string | null {
  const text = value?.trim();
  if (!text) return null;
  const java =
    /^[a-z]{3} ([a-z]{3}) (\d{1,2}) (\d{2}:\d{2}:\d{2}) (?:UTC|GMT) (\d{4})$/i.exec(
      text,
    );
  const named =
    /^(?:[a-z]{3}, )?(\d{1,2})[ -]([a-z]{3})[a-z]*[ -](\d{4})(?: (\d{2}:\d{2}:\d{2}) (?:UTC|GMT|\+0000))?$/i.exec(
      text,
    ) ?? null;
  const monthFirst = /^([a-z]{3})[a-z]* (\d{1,2}), (\d{4})$/i.exec(text);
  const [year, month, day, time] = java
    ? [java[4], java[1], java[2], java[3]]
    : named
      ? [named[3], named[2], named[1], named[4]]
      : monthFirst
        ? [monthFirst[3], monthFirst[1], monthFirst[2], undefined]
        : [];
  if (!year) return publicationTimestamp(text);
  const index = months.indexOf(month!.toLowerCase()) + 1;
  if (!index) return null;
  return publicationTimestamp(
    `${year}-${String(index).padStart(2, "0")}-${day!.padStart(2, "0")}` +
      (time ? `T${time}Z` : ""),
  );
}

export type SiteJobPage =
  | { state: "gone" }
  /** Not a job page this reader understands. */
  | { state: "unreadable" }
  | {
      state: "open";
      title: string | null;
      description: string | null;
      /** Places as written, for example "Chennai, IND". */
      places: string[];
      address: {
        city: string | null;
        region: string | null;
        country: string;
      }[];
      /** ISO codes of every place that could be read. */
      countries: string[];
      date: string | null;
    };

type Node = ReturnType<typeof parseDocument>["children"][number];
const text = (node: Node | Node[]) =>
  DomUtils.textContent(node).replace(/\s+/g, " ").trim();

/**
 * One job page. Older sites carry schema.org address and date tags; newer ones
 * only show labelled lines ("Job Location: Chennai, IND") or bare lines. Pages
 * for a filled job answer 200 with "You can't view this job".
 */
export function readJobPage(html: string, pageUrl: URL): SiteJobPage {
  const nodes = parseDocument(html).children;
  const props = DomUtils.findAll((el) => !!el.attribs.itemprop, nodes),
    prop = (name: string) => props.find((el) => el.attribs.itemprop === name),
    value = (el: (typeof props)[number] | undefined) =>
      el ? (el.attribs.content ?? text(el)).trim() || null : null;
  const posting = DomUtils.findOne(
    (el) => /(?:^|\/)JobPosting$/.test(el.attribs.itemtype ?? ""),
    nodes,
  );
  const descriptionNode = prop("description");
  if (!posting && !descriptionNode)
    return /can(?:'|’|&#39;)t view this job|job (?:is )?(?:no longer|not) available|no longer (?:available|accepting)|position has been filled/i.test(
      text(nodes),
    )
      ? { state: "gone" }
      : { state: "unreadable" };

  const places: string[] = [],
    address: Extract<SiteJobPage, { state: "open" }>["address"] = [],
    countries = new Set<string>();
  function place(written: string | null) {
    const code = written && placeCountry(written);
    if (!written || !code) return false;
    if (!places.includes(written)) places.push(written);
    countries.add(code);
    return true;
  }
  for (const node of props.filter((el) => el.attribs.itemprop === "address")) {
    const parts = DomUtils.findAll(
        (el) => !!el.attribs.itemprop,
        node.children,
      ),
      part = (name: string) =>
        value(parts.find((el) => el.attribs.itemprop === name));
    const city = part("addressLocality"),
      region = part("addressRegion"),
      code = part("addressCountry");
    if (code) {
      const written = [city, region, code].filter(Boolean).join(", ");
      // "IN" alone is a country here, so it is read with a city in front.
      if (place(city || region ? written : "-, " + code))
        address.push({
          city,
          region,
          country: placeCountry("-, " + code) ?? code,
        });
    } else place(part("streetAddress"));
  }

  // Lines above the description: a label ("Job Location:") and its value.
  const lines = DomUtils.findAll(
    (el) => /(?:^|\s)joblayouttoken(?:\s|$)/.test(el.attribs.class ?? ""),
    nodes,
  ).flatMap((el) => {
    if (DomUtils.findOne((child) => !!child.attribs.itemprop, el.children))
      return [];
    const label = DomUtils.findOne(
        (child) => /joblayouttoken-label/.test(child.attribs.class ?? ""),
        el.children,
      ),
      all = text(el),
      name = label ? text(label) : "";
    const written = all.slice(name.length).trim();
    return written && written.length <= 200
      ? [{ name: name.replace(/\s*:$/, "").toLowerCase(), written }]
      : [];
  });
  if (!countries.size)
    for (const line of lines)
      if (/location|city|country|market/.test(line.name)) place(line.written);
  // No label: only a full place or a country's own name counts, so a line such
  // as "Permanent" or "IT" is never read as one.
  if (!countries.size)
    for (const line of lines) if (!line.name) place(line.written);

  const slashDates = lines.flatMap(({ name, written }) => {
    const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(written);
    return match ? [{ name, a: +match[1], b: +match[2], year: match[3] }] : [];
  });
  function postedLine() {
    const posted = lines.find((line) =>
      /^(?:date posted|posted|posting (?:start )?date|date)$/.test(line.name),
    );
    if (!posted) return null;
    const slash = slashDates.find((date) => date.name === posted.name);
    if (!slash) return siteDate(posted.written);
    // 04/12 is April or December: another date on the page, or the page's
    // language, tells which; otherwise the date is left out.
    const locale = /-([a-z]{2}_[A-Z]{2})\/?$/.exec(pageUrl.pathname)?.[1];
    const dayFirst = slashDates.some((date) => date.a > 12)
      ? true
      : slashDates.some((date) => date.b > 12)
        ? false
        : locale === "en_US"
          ? false
          : locale
            ? true
            : null;
    if (dayFirst === null) return null;
    const [day, month] = dayFirst ? [slash.a, slash.b] : [slash.b, slash.a];
    return publicationTimestamp(
      `${slash.year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    );
  }
  return {
    state: "open",
    title: value(prop("title")),
    description: descriptionNode
      ? DomUtils.getInnerHTML(descriptionNode)
      : null,
    // "India" next to "Chennai, Tamil Nadu" adds nothing.
    places: places.filter(
      (written) =>
        written.includes(",") ||
        !places.some(
          (other) =>
            other.includes(",") &&
            placeCountry(other) === placeCountry(written),
        ),
    ),
    address,
    countries: [...countries],
    date: siteDate(value(prop("datePosted"))) ?? postedLine(),
  };
}
