import { parseDocument, DomUtils } from "htmlparser2";
import { sapBoards } from "../../src/shared/sap-boards.ts";

export function sapRequest(url: URL) {
  const board = Object.values(sapBoards).find((b) => b.host === url.hostname);
  if (!board) return null;
  const html = board.format === "html";
  if (
    url.pathname !== (html ? "/search/" : "/services/recruiting/v1/jobs") ||
    [...url.searchParams].some(
      ([key, val]) =>
        key !== (html ? "startrow" : "pageNumber") || !/^\d{1,6}$/.test(val),
    )
  )
    throw new Error("Invalid career search URL");
  const offset = Number(
    url.searchParams.get(html ? "startrow" : "pageNumber") ?? 0,
  );
  const init: RequestInit = html
    ? { method: "GET", headers: { Accept: "text/html" } }
    : {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          locale: "en_US",
          pageNumber: offset,
          sortBy: "",
          keywords: "",
          location: "",
          facetFilters: {},
          brand: "",
          skills: [],
          categoryId: 0,
          alertId: "",
          rcmCandidateId: "",
        }),
      };
  return { html, offset, init };
}

export function parseSapPage(
  body: string,
  url: URL,
  html: boolean,
  offset: number,
) {
  if (!html) {
    const data = JSON.parse(body);
    if (
      !Array.isArray(data.jobSearchResult) ||
      !Number.isSafeInteger(data.totalJobs) ||
      data.totalJobs < 0
    )
      throw new Error("Invalid job list");
    const rows = data.jobSearchResult.map(
      (entry: { response?: Record<string, unknown> }) => {
        const r = entry?.response;
        if (
          !r ||
          !/^\d+$/.test(String(r.id)) ||
          typeof r.unifiedStandardTitle !== "string" ||
          typeof r.unifiedUrlTitle !== "string"
        )
          throw new Error("Invalid job entry");
        return {
          id: String(r.id),
          title: r.unifiedStandardTitle,
          url: new URL(
            "/job/" +
              encodeURIComponent(r.unifiedUrlTitle) +
              "/" +
              r.id +
              "-en_US",
            url,
          ).href,
          date: r.unifiedStandardStart,
          location: Array.isArray(r.jobLocationShort)
            ? String(r.jobLocationShort[0] ?? "")
                .replace(/<br\s*\/?>/gi, " ")
                .trim()
            : null,
        };
      },
    );
    if (rows.length !== Math.min(10, Math.max(0, data.totalJobs - offset * 10)))
      throw new Error("Incomplete search page");
    return {
      rows,
      total: data.totalJobs,
      next: (offset + 1) * 10 < data.totalJobs ? offset + 1 : null,
    };
  }
  const doc = parseDocument(body);
  const range = /Results\s+([\d,]+)\s+to\s+([\d,]+)\s+of\s+([\d,]+)/i.exec(
    body,
  );
  if (!range) throw new Error("Unverified result range");
  const [start, end, total] = range
    .slice(1)
    .map((s) => Number(s.replaceAll(",", "")));
  const rows = DomUtils.findAll(
    (el) =>
      el.name === "tr" &&
      el.attribs.class?.split(" ").includes("data-row") === true,
    doc.children,
  ).map((row) => {
    const fields = DomUtils.findAll((el) => !!el.attribs.class, row.children);
    const field = (c: string) =>
      fields.find((el) => el.attribs.class.split(/\s+/).includes(c));
    const a = field("jobTitle-link");
    if (!a) throw new Error("Missing job link");
    const detail = new URL(a.attribs.href, url),
      id = /^(?:\/[\w-]+)?\/job\/[^/]+\/(\d+)\/?$/.exec(detail.pathname)?.[1];
    if (!id || detail.origin !== url.origin)
      throw new Error("Invalid job identity");
    return {
      id,
      title: DomUtils.textContent(a).trim(),
      url: detail.href,
      date: DomUtils.textContent(field("jobDate") ?? []).trim(),
      location: DomUtils.textContent(field("jobLocation") ?? []).trim(),
    };
  });
  if (
    start !== offset + 1 ||
    end > total ||
    rows.length !== end - start + 1 ||
    !rows.length
  )
    throw new Error("Incomplete job list");
  return { rows, total, next: end < total ? end : null };
}
