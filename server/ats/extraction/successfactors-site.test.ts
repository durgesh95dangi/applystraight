// SAP Career Site boards: how the list is found, what counts as India, and
// which job pages are read. Run: npm run test:career-site
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  boardConfig,
  detectCareerSite,
  validateBoard,
} from "../../../src/shared/ats.ts";
import { readJobPage, readSitemap, siteDate } from "../career-site.ts";
import { placeCountry, slugPlace } from "../place-country.ts";
import { saveSiteChecks } from "../site-checks.ts";
import { testConnection } from "../tester.ts";
import { extractJobs } from "./engine.ts";
import type { KnownSiteJob } from "./successfactors-site.ts";
import type { BoardSource } from "./types.ts";

// The connector checks that the domain has public addresses, so the test name
// must resolve; the answers below are fixed and nothing is requested from it.
const host = "www.example.com",
  origin = "https://" + host;
const board: BoardSource = {
  id: crypto.randomUUID(),
  company_id: crypto.randomUUID(),
  provider: "successfactors_site",
  board_identifier: host,
  api_region: "global",
};
const reply = (body: string, type: string, status = 200) =>
  new Response(body, { status, headers: { "content-type": type } });
const sitemap = (jobs: [slug: string, id: string, lastmod?: string][]) =>
  `<urlset>${jobs
    .map(
      ([slug, id, lastmod = "2026-12-26"]) =>
        `<url><loc>${origin}/job/${slug}/${id}/</loc><lastmod>${lastmod}</lastmod></url>`,
    )
    .join("")}</urlset>`;
const jobPage = (city: string, code: string) =>
  `<div itemscope itemtype="http://schema.org/JobPosting">
    <span itemprop="title">Data Engineer</span>
    <meta itemprop="datePosted" content="Sat Dec 19 02:00:00 UTC 2026">
    <span itemprop="jobLocation"><span itemprop="address">
      <meta itemprop="addressLocality" content="${city}">
      <meta itemprop="addressCountry" content="${code}"></span></span>
    <span itemprop="description"><p>Build pipelines.</p></span></div>`;

/** A site made of fixed answers; anything else is a 404. */
function site(answers: Record<string, () => Response>) {
  const calls: string[] = [];
  const fetcher = async (href: string) => {
    const url = new URL(href);
    calls.push(url.pathname + url.search);
    const answer = answers[url.pathname + url.search] ?? answers[url.pathname];
    return answer ? answer() : reply("not found", "text/html", 404);
  };
  return { calls, fetcher };
}
const robots = (text: string) => () => reply(text, "text/plain");
const run = (
  fetcher: ReturnType<typeof site>["fetcher"],
  options: Parameters<typeof extractJobs>[2] = {},
) => extractJobs(board, fetcher, { paceMs: 0, ...options });
const known = (rows: Record<string, Partial<KnownSiteJob>>) => async () =>
  new Map<string, KnownSiteJob>(
    Object.entries(rows).map(([id, row]) => [
      id,
      {
        verdict: null,
        lastmod: null,
        checked_at: null,
        stored: null,
        has_description: false,
        ...row,
      },
    ]),
  );

test("only the careers domain is needed", () => {
  for (const typed of [
    "WWW.Example.com",
    "https://www.example.com/search/?q=x",
  ])
    assert.equal(
      boardConfig({ provider: "successfactors_site", board_identifier: typed })
        .board_identifier,
      host,
    );
  const found = detectCareerSite(host);
  assert.equal(found.status, "supported");
  assert.equal(
    found.status === "supported" && found.api_url,
    origin + "/sitemap.xml",
  );
  for (const bad of ["", "localhost", "10.0.0.1", "not a domain"])
    assert.equal(detectCareerSite(bad).status, "invalid", bad);
  // Covered by the older type: saving it twice would store every job twice.
  assert.equal(detectCareerSite("careers.hcltech.com").status, "invalid");
  assert.throws(() =>
    validateBoard({
      provider: "successfactors_site",
      board_identifier: "careers.hcltech.com",
    }),
  );
});

test("places: India, elsewhere, or not known", () => {
  assert.equal(placeCountry("Bengaluru, KA, IN, 560001"), "IN");
  assert.equal(placeCountry("Chennai, IND"), "IN");
  assert.equal(placeCountry("Indianapolis, IN"), "US");
  assert.equal(placeCountry("Greater London, England"), "GB");
  assert.equal(placeCountry("IT"), null);
  assert.deepEqual(slugPlace("Bengaluru-Associate-Consultant-KA-560001"), {
    country: "IN",
    city: "Bengaluru",
    title: "Associate Consultant",
  });
  assert.equal(slugPlace("PUNE-Java-Lead-IND-411005").country, "IN");
  assert.equal(slugPlace("Kuala-Lumpur-Analyst").country, "MY");
  assert.equal(slugPlace("Senior-Developer").country, null);
});

test("a lastmod shared by every job is ignored", () => {
  const base = new URL(origin);
  const same = readSitemap(
    sitemap([
      ["A-B", "1"],
      ["C-D", "2"],
    ]),
    base,
  );
  assert.deepEqual(
    same.entries.map((e) => e.lastmod),
    [null, null],
  );
  const mixed = readSitemap(
    sitemap([
      ["A-B", "1", "2026-12-01"],
      ["C-D", "2"],
    ]),
    base,
  );
  assert.deepEqual(
    mixed.entries.map((e) => e.lastmod),
    ["2026-12-01", "2026-12-26"],
  );
});

test("job pages: filled, labelled lines and dates", () => {
  const url = new URL(origin + "/job/X/84085-en_GB/");
  assert.equal(
    readJobPage(
      "<p>You can't view this job because it's not available</p>",
      url,
    ).state,
    "gone",
  );
  const page = readJobPage(
    `<span itemprop="title">Analyst</span>
     <div class="joblayouttoken"><span class="joblayouttoken-label">Job Location:</span> Chennai, IND</div>
     <div class="joblayouttoken"><span class="joblayouttoken-label">Posting Start Date:</span> 04/12/2026</div>
     <span itemprop="description"><p>Text</p></span>`,
    url,
  );
  assert.equal(page.state, "open");
  if (page.state !== "open") return;
  assert.deepEqual(page.countries, ["IN"]);
  assert.match(page.date ?? "", /^2026-12-04/);
  const both = readJobPage(
    `<div class="joblayouttoken">India</div><div class="joblayouttoken">Chennai, Tamil Nadu</div><span itemprop="description">Text</span>`,
    url,
  );
  assert.deepEqual(both.state === "open" && both.places, [
    "Chennai, Tamil Nadu",
  ]);
  assert.match(siteDate("Sat Dec 19 02:00:00 UTC 2026") ?? "", /^2026-12-19/);
});

test("sitemap: keeps India, skips other countries, reads unplaced pages", async () => {
  const { calls, fetcher } = site({
    "/robots.txt": robots("User-agent: *\nDisallow: /services/"),
    "/sitemap.xml": () =>
      reply(
        sitemap([
          ["Pune-Data-Engineer", "10"],
          ["London-Data-Engineer", "11"],
          ["Data-Engineer", "12"],
          ["Platform-Engineer", "13"],
        ]),
        "application/xml",
      ),
    "/job/Pune-Data-Engineer/10/": () =>
      reply(jobPage("Pune", "IN"), "text/html"),
    "/job/Data-Engineer/12/": () => reply(jobPage("Noida", "IN"), "text/html"),
    "/job/Platform-Engineer/13/": () =>
      reply(jobPage("Madrid", "ES"), "text/html"),
  });
  const result = await run(fetcher);
  assert.equal(result.error, null);
  assert.equal(result.snapshot_complete, true);
  assert.equal(result.received, 4);
  assert.deepEqual(result.jobs.map((job) => job.external_job_id).sort(), [
    "10",
    "12",
  ]);
  assert.ok(result.jobs.every((job) => job.description_html));
  assert.match(result.jobs[0].source_published_at ?? "", /^2026-12-19/);
  assert.ok(!calls.some((path) => path.includes("London")));
  assert.deepEqual(
    result.site?.checks.map((c) => [c.external_job_id, c.verdict]).sort(),
    [
      ["10", "india"],
      ["12", "india"],
      ["13", "elsewhere"],
    ],
  );
});

test("a page already read, or a stored job, is not read again", async () => {
  const now = new Date().toISOString();
  const { calls, fetcher } = site({
    "/robots.txt": robots(""),
    "/sitemap.xml": () =>
      reply(
        sitemap([
          ["Data-Engineer", "1"],
          ["Pune-Data-Engineer", "2"],
          ["Pune-Old-Job", "3"],
        ]),
        "application/xml",
      ),
  });
  const result = await run(fetcher, {
    siteKnown: known({
      1: { verdict: "elsewhere", checked_at: now },
      2: {
        verdict: "india",
        checked_at: now,
        stored: "active",
        has_description: true,
      },
      3: { verdict: "gone", checked_at: now, stored: "active" },
    }),
  });
  assert.deepEqual(calls, ["/robots.txt", "/sitemap.xml"]);
  // The filled job is not observed, so the usual closing rules apply to it.
  assert.deepEqual(result.observed_ids.sort(), ["1", "2"]);
});

test("no page is read for a title without a role", async () => {
  const { calls, fetcher } = site({
    "/robots.txt": robots(""),
    "/sitemap.xml": () =>
      reply(
        sitemap([
          ["Chef", "1"],
          ["Pune-Chef", "2"],
        ]),
        "application/xml",
      ),
  });
  const result = await run(fetcher, { needsDetail: async () => false });
  assert.equal(calls.length, 2);
  assert.deepEqual(
    result.jobs.map((job) => job.external_job_id),
    ["2"],
  );
});

test("falls back in order, and robots.txt closes a door", async () => {
  const rss = `<rss><channel><item><title>Data Engineer (Pune, MH, IN, 411001)</title><link>${origin}/job/Pune-Data-Engineer/5/</link></item></channel></rss>`;
  const page = {
    "/job/Pune-Data-Engineer/5/": () =>
      reply(jobPage("Pune", "IN"), "text/html"),
  };
  const open = site({
    "/robots.txt": robots(""),
    "/sitemap.xml": () => reply("<urlset></urlset>", "application/xml"),
    "/services/rss/job/": () => reply(rss, "application/rss+xml"),
    ...page,
  });
  const fromRss = await run(open.fetcher);
  assert.equal(fromRss.site?.stats.method, "rss");
  assert.equal(fromRss.jobs.length, 1);
  // A feed may be cut short: it never closes jobs.
  assert.equal(fromRss.snapshot_complete, false);

  const closed = site({
    "/robots.txt": robots("User-agent: *\nDisallow: /services/"),
    "/sitemap.xml": () => reply("<urlset></urlset>", "application/xml"),
    "/services/rss/job/": () => reply(rss, "application/rss+xml"),
  });
  const refused = await run(closed.fetcher);
  assert.ok(!closed.calls.some((path) => path.startsWith("/services/")));
  assert.equal(refused.error?.code, "ROBOTS_DISALLOWED");
});

test("a block ends the run: no other way in is tried", async () => {
  const blocked = site({
    "/robots.txt": robots(""),
    "/sitemap.xml": () => reply("denied", "text/html", 403),
  });
  const result = await run(blocked.fetcher);
  assert.equal(result.error?.code, "ACCESS_DENIED");
  assert.deepEqual(blocked.calls, ["/robots.txt", "/sitemap.xml"]);

  const later = site({
    "/robots.txt": robots(""),
    "/sitemap.xml": () =>
      reply(
        sitemap([
          ["Pune-A", "1"],
          ["Pune-B", "2"],
        ]),
        "application/xml",
      ),
    "/job/Pune-B/2/": () => reply("slow down", "text/html", 429),
  });
  const half = await run(later.fetcher);
  assert.equal(half.error?.code, "PROVIDER_RATE_LIMIT");
  assert.equal(half.snapshot_complete, false);
  assert.equal(later.calls.length, 3);
});

test("the connection test counts the list", async () => {
  const { fetcher } = site({
    "/robots.txt": robots(""),
    "/sitemap.xml": () =>
      reply(
        sitemap([
          ["Pune-A", "1"],
          ["London-B", "2"],
        ]),
        "application/xml",
      ),
  });
  const result = await testConnection(board, fetcher, { paceMs: 0 });
  assert.equal(result.status, "connected");
  assert.equal(result.job_count, 2);
});

test("checks: India pages are kept back when storing a job failed", async () => {
  const queries: unknown[][] = [];
  const pool = {
    query: async (_: string, values: unknown[]) => void queries.push(values),
  } as unknown as Parameters<typeof saveSiteChecks>[0];
  const data = {
    stats: {} as never,
    checks: [
      { external_job_id: "1", verdict: "india" as const, lastmod: null },
      { external_job_id: "2", verdict: "elsewhere" as const, lastmod: null },
    ],
    listed_ids: ["1", "2"],
  };
  await saveSiteChecks(pool, board.id, data, false, true);
  assert.equal(queries.length, 1);
  assert.deepEqual(JSON.parse(queries[0][1] as string), [data.checks[1]]);
});
