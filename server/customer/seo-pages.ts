import {
  fillHomepageSections,
  homepageFacts,
  PRICE_LINE,
} from "./homepage-jobs.ts";
import type { Pool } from "pg";
import { buildJobSlug } from "../../src/shared/customer-completion.ts";
import { quote, star, starFilled, user } from "../../src/shared/icon-paths.ts";
import {
  REVIEWS,
  TESTIMONIALS,
  type Review,
  type Testimonial,
} from "../../src/shared/reviews.ts";
import { FREE_TRIAL_ON, TRIAL_DAYS } from "../../src/shared/paywall.ts";
import { newJobMsLeft } from "../../src/shared/new-job.ts";
import { cleanJobTitle, daysAgo } from "../../src/shared/seo-text.ts";
import {
  capitalise,
  cataloguePlaceText,
  findRolePage,
  getSeoCatalogue,
  GROUP_ORDER,
  indexedRolePages,
  isIndexed,
  levelPages,
  pageLabel,
  placePages,
  placePhrase,
  plural,
  rolePage,
  rolePhrase,
  SEO_PLACES,
  type CatalogueJob,
  type RolePage,
  type SeoCatalogue,
} from "./seo-catalogue.ts";
import {
  CHECKED_ON,
  CONTENT_UPDATED,
  renderLlmsTxt,
  siteArticles,
  type Article,
  type SiteFacts,
} from "./seo-content.ts";
import {
  esc,
  htmlResponse,
  linkList,
  renderPage,
  type Faq,
  type PublicPage,
} from "./seo-html.ts";

/**
 * Server-rendered public pages: /jobs, role, place and level pages, About, How
 * it works, guides, comparisons, the blog, llms.txt and the live parts of the
 * homepage. Every number comes from the jobs in the database.
 */

const DAY = 86_400_000;
const PAGE_JOBS = 20;
const INDIA_POST = "/blog/remote-design-jobs-open-to-india";

const foundWithin = (jobs: CatalogueJob[], days: number) => {
  const since = Date.now() - days * DAY;
  return jobs.filter((job) => job.first_seen_at.getTime() >= since).length;
};

export function siteFacts(catalogue: SeoCatalogue): SiteFacts {
  return {
    jobs: catalogue.jobs.length,
    week: foundWithin(catalogue.jobs, 7),
    companies: catalogue.companies,
  };
}

const dateFormat = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options });
const monthYear = () =>
  dateFormat({ month: "short", year: "numeric" })
    .format(new Date())
    .replace("Sept", "Sep");
const today = () =>
  dateFormat({ day: "numeric", month: "long", year: "numeric" }).format(
    new Date(),
  );

export const jobPath = (
  job: Pick<CatalogueJob, "id" | "title" | "company_name">,
) => `/jobs/${buildJobSlug(job.title, job.company_name, job.id)}`;

/** One row of a job list: title, company and place, and when it was found. */
const jobItem = (job: CatalogueJob) =>
  `<li><a href="${esc(jobPath(job))}"><strong>${esc(cleanJobTitle(job.title))}${newJobMsLeft(job.first_seen_at) ? " <b>New</b>" : ""}</strong><span>${esc(`${job.company_name} · ${cataloguePlaceText(job)}`)}</span><time datetime="${job.first_seen_at.toISOString()}">Found ${daysAgo(job.first_seen_at)}</time></a></li>`;

function topCompanies(jobs: CatalogueJob[], limit = 5) {
  const counts = new Map<string, number>();
  for (const job of jobs)
    counts.set(job.company_name, (counts.get(job.company_name) ?? 0) + 1);
  return [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([name]) => name);
}

/** Yearly pay in the currency most of these jobs give, or null under 3 jobs. */
function salaryRange(jobs: CatalogueJob[]) {
  const byCurrency = new Map<string, Array<[number, number]>>();
  for (const job of jobs) {
    const pay = job.salary_ranges.find(
      (item) =>
        item.period === "annual" && item.currency && (item.min ?? item.max),
    );
    if (!pay) continue;
    const low = pay.min ?? pay.max!;
    const high = pay.max ?? pay.min!;
    // Skips typing mistakes such as 120 for 120,000.
    if (low < 5000 || high < low) continue;
    const list = byCurrency.get(pay.currency!) ?? [];
    list.push([low, high]);
    byCurrency.set(pay.currency!, list);
  }
  const [best] = [...byCurrency].sort((a, b) => b[1].length - a[1].length);
  if (!best || best[1].length < 3) return null;
  const [currency, ranges] = best;
  const low = Math.min(...ranges.map((range) => range[0]));
  const high = Math.max(...ranges.map((range) => range[1]));
  return {
    currency,
    count: ranges.length,
    text: `${currency} ${Math.round(low).toLocaleString("en-US")} to ${Math.round(high).toLocaleString("en-US")} a year`,
  };
}

const seniorShare = (jobs: CatalogueJob[]) =>
  jobs.length
    ? Math.round(
        (100 *
          jobs.filter((job) =>
            ["senior", "staff", "lead", "principal"].includes(
              job.seniority_level,
            ),
          ).length) /
          jobs.length,
      )
    : 0;

const listNames = (names: string[]) =>
  names.length < 2
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

function roleFaqs(page: RolePage): Faq[] {
  const { jobs } = page;
  if (!jobs.length) return [];
  const about = `${rolePhrase(page)}s${placePhrase(page)}`;
  const pay = salaryRange(jobs);
  const usd = jobs.filter((job) =>
    job.salary_ranges.some((item) => item.currency === "USD"),
  ).length;
  const week = foundWithin(jobs, 7);
  return [
    {
      q: `Which companies are hiring ${about}?`,
      a: `${topCompanies(jobs, 5).length === 1 ? "Right now it’s" : "The ones with the most jobs listed right now are"} ${listNames(topCompanies(jobs, 5))}. The list changes as companies add and close jobs.`,
    },
    {
      q: "Do these jobs pay in USD?",
      a: usd
        ? `${usd} of the ${plural(jobs.length, "job")} here ${usd === 1 ? "gives" : "give"} pay in US dollars.${pay ? ` Where companies post yearly pay in ${pay.currency}, it runs from ${pay.text.replace(`${pay.currency} `, "")}.` : ""} Many companies don’t post pay at all, so check the job’s own page.`
        : "None of the companies listed here give pay in US dollars right now. Many don’t post pay at all, so ask in the first call.",
    },
    {
      q: "How new are these jobs?",
      a: `The newest one was found ${daysAgo(jobs[0].first_seen_at)}. ${week ? `${plural(week, "job")} here ${week === 1 ? "was" : "were"} found in the last 7 days.` : "None were found in the last 7 days."} The newest is always at the top.`,
    },
  ];
}

/** The app's job list with this role (and remote) already picked, any date. */
function exploreLink(page: RolePage) {
  // These two are found by title; the app has no such role to pick.
  if (["design-lead", "brand-designer"].includes(page.role.slug))
    return "/explore?pick=role";
  const remote = page.place?.kind === "remote" ? "&workplace=remote" : "";
  return `/explore?role=${page.role.slug}${remote}&discovered=any`;
}

function renderRolePage(
  catalogue: SeoCatalogue,
  page: RolePage,
  origin: string,
): Response {
  const { jobs, role, place } = page;
  const label = pageLabel(page);
  const phrase = `${rolePhrase(page)} ${jobs.length === 1 ? "job" : "jobs"}${placePhrase(page)}`;
  const count = jobs.length.toLocaleString("en-US");
  const week = foundWithin(jobs, 7);
  const threeDays = foundWithin(jobs, 3);
  const senior = seniorShare(jobs);
  const pay = salaryRange(jobs);
  const companies = topCompanies(jobs);

  const lead = !jobs.length
    ? `There are no ${rolePhrase(page)} jobs${placePhrase(page)} on the careers pages we read today. New ones show up here as soon as we find them.`
    : [
        `${count} ${phrase}.`,
        week
          ? `${week.toLocaleString("en-US")} were found in the last 7 days${threeDays ? `, ${threeDays.toLocaleString("en-US")} of them in the last 3` : ""}.`
          : `The newest was found ${daysAgo(jobs[0].first_seen_at)}.`,
      ].join(" ");

  const facts: Array<[string, string]> = [
    ["Found this week", week.toLocaleString("en-US")],
  ];
  if (!page.level) facts.push(["Senior or above", `${senior}%`]);
  if (pay) facts.push([`Pay, from ${plural(pay.count, "job")}`, pay.text]);
  if (companies.length) facts.push(["Hiring most", companies.join(", ")]);

  const toLink = (item: RolePage) => ({
    href: item.path,
    label: pageLabel(item),
    count: item.jobs.length,
  });
  const sameRolePlaces = role.design ? placePages(catalogue, page) : [];
  const levels = role.design ? levelPages(catalogue, page) : [];
  const siblings = [...catalogue.roles.values()]
    .filter((item) => item.slug !== role.slug && item.group === role.group)
    .map((item) => rolePage(catalogue, item.slug, place))
    .filter((item): item is RolePage => item !== null && isIndexed(item))
    .sort((a, b) => b.jobs.length - a.jobs.length)
    .slice(0, 12);

  const hub = rolePage(catalogue, role.slug)!;
  const crumbs = [
    { name: "Jobs", path: "/jobs" },
    { name: pageLabel(hub), path: hub.path },
    ...(place ? [{ name: label, path: page.path }] : []),
  ];

  const body = `${
    jobs.length
      ? `<div class="pg-role"><section><h2>Newest ${esc(rolePhrase(page))} jobs${esc(placePhrase(page))}</h2>
<ul class="led">${jobs.slice(0, PAGE_JOBS).map(jobItem).join("")}</ul>
${jobs.length > PAGE_JOBS ? `<p class="pg-more">Showing the newest ${PAGE_JOBS} of ${count}. <a href="${esc(exploreLink(page))}">See the rest and filter them</a>.</p>` : ""}</section>
<dl class="pg-facts">${facts.map(([term, value]) => `<div><dt>${esc(term)}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl></div>`
      : ""
  }
${linkList(`${capitalise(page.level ? `${page.level.slug} ${role.noun}` : role.noun)} jobs in other places`, sameRolePlaces.map(toLink))}
${linkList("By level", levels.map(toLink))}
${linkList(place ? `Other roles, ${place.name}` : `Other ${role.group.toLowerCase()} roles`, siblings.map(toLink))}
<p class="pg-updated">Updated ${today()}</p>`;

  const title = jobs.length
    ? `${count} ${phrase} (${monthYear()})`
    : `${label} (${monthYear()})`;
  const description = !jobs.length
    ? `No ${rolePhrase(page)} jobs${placePhrase(page)} today. New ones from company careers pages show up here as soon as we find them.`
    : page.level
      ? `${count} ${page.level.slug} ${role.noun} jobs${place?.slug === "remote" ? " you can do remotely" : placePhrase(page)}, from company careers pages. Updated daily, newest first.`
      : `${count} ${phrase}, straight from company careers pages. Newest first, updated every day. You apply on the company’s site.`;

  return htmlResponse(
    renderPage(
      {
        path: page.path,
        title,
        description,
        crumbs,
        h1: label,
        lead,
        body,
        faqs: roleFaqs(page),
        index: isIndexed(page),
        searchHeader: true,
      },
      origin,
    ),
  );
}

function renderJobsHub(catalogue: SeoCatalogue, origin: string): Response {
  const hubs = [...catalogue.roles.values()]
    .map((role) => rolePage(catalogue, role.slug)!)
    .filter((page) => page.jobs.length > 0)
    .sort((a, b) => b.jobs.length - a.jobs.length);
  const design = [...catalogue.roles.values()]
    .filter((role) => role.design)
    .flatMap((role) =>
      SEO_PLACES.map((place) => rolePage(catalogue, role.slug, place)!),
    )
    .filter(isIndexed)
    .sort((a, b) => b.jobs.length - a.jobs.length);
  const toLink = (page: RolePage) => ({
    href: page.path,
    label: pageLabel(page),
    count: page.jobs.length,
  });
  const facts = siteFacts(catalogue);
  return htmlResponse(
    renderPage(
      {
        path: "/jobs",
        title: "All roles: tech and design jobs",
        description:
          "Pick a role and see open jobs straight from company careers pages, newest first. Design, engineering and more.",
        crumbs: [{ name: "Jobs", path: "/jobs" }],
        h1: "All roles",
        searchHeader: true,
        lead: `${plural(facts.jobs, "job")} from ${facts.companies.toLocaleString("en-US")} companies. Pick a role and start with the newest.`,
        body: `${GROUP_ORDER.map((group) =>
          linkList(
            group,
            hubs.filter((page) => page.role.group === group).map(toLink),
          ),
        ).join("\n")}
${linkList("Design jobs by place", design.map(toLink))}
<p class="pg-updated">Updated ${today()}</p>`,
      },
      origin,
    ),
  );
}

function blockHtml(block: Article["blocks"][number]): string {
  if ("table" in block)
    return `<section class="pg-sec"><h2>${esc(block.h)}</h2><div class="pg-table"><table><thead><tr>${block.table.head.map((cell) => `<th scope="col">${esc(cell)}</th>`).join("")}</tr></thead><tbody>${block.table.rows
      .map(
        ([first, ...rest]) =>
          `<tr><th scope="row">${esc(first)}</th>${rest.map((cell) => `<td>${esc(cell)}</td>`).join("")}</tr>`,
      )
      .join("")}</tbody></table></div></section>`;
  return `<section class="pg-sec pg-text"><h2>${esc(block.h)}</h2><div class="pg-in">${(block.p ?? []).map((text) => `<p>${esc(text)}</p>`).join("")}${block.list ? `<ul>${block.list.map((text) => `<li>${esc(text)}</li>`).join("")}</ul>` : ""}</div></section>`;
}

const articleJsonLd = (
  path: string,
  headline: string,
  description: string,
  modified: string,
  origin: string,
) => ({
  "@type": "Article",
  headline,
  description,
  datePublished: CONTENT_UPDATED,
  dateModified: modified,
  author: {
    "@type": "Organization",
    name: "ApplyStraight",
    url: `${origin}/about`,
  },
  publisher: { "@id": `${origin}/#organization` },
  mainEntityOfPage: `${origin}${path}`,
  image: `${origin}/og.png`,
});

function renderArticle(article: Article, origin: string): Response {
  const page: PublicPage = {
    path: article.path,
    title: article.title,
    description: article.description,
    crumbs: [
      ...(article.kind === "guide" ? [{ name: "Guides", path: "/blog" }] : []),
      { name: article.crumb, path: article.path },
    ],
    h1: article.h1,
    lead: article.lead,
    body: `${article.quote ? `<blockquote class="pg-quote">${esc(article.quote)}</blockquote>` : ""}
${article.blocks.map(blockHtml).join("\n")}
${article.links ? linkList("Keep going", article.links) : ""}
${
  article.sources
    ? `<div class="pg-src"><p>Sources, checked on ${CHECKED_ON}:</p><ul>${article.sources.map((source) => `<li><a href="${esc(source.href)}" rel="noopener">${esc(source.label)}</a></li>`).join("")}</ul><p>Other sites’ names belong to their owners. ApplyStraight isn’t connected with them.</p></div>`
    : ""
}`,
    faqs: article.faqs,
  };
  if (article.kind !== "page") {
    page.ogType = "article";
    page.jsonLd = [
      articleJsonLd(
        article.path,
        article.title,
        article.description,
        CONTENT_UPDATED,
        origin,
      ),
    ];
  }
  return htmlResponse(renderPage(page, origin));
}

function renderBlog(facts: SiteFacts, origin: string): Response {
  const card = (path: string, title: string, text: string) =>
    `<li><a href="${esc(path)}"><strong>${esc(title)}</strong><span>${esc(text)}</span></a></li>`;
  const articles = siteArticles(facts);
  const cards = (kind: Article["kind"]) =>
    articles
      .filter((article) => article.kind === kind)
      .map((article) => card(article.path, article.title, article.description))
      .join("");
  return htmlResponse(
    renderPage(
      {
        path: "/blog",
        title: "Hiring data and job search guides",
        description:
          "What we see on company careers pages, and guides for finding a design or tech job.",
        crumbs: [{ name: "Blog", path: "/blog" }],
        h1: "Hiring data and job search guides",
        lead: "What we see on company careers pages, and what helps your search.",
        body: `<section class="pg-sec pg-list"><h2>From the data</h2><ul class="led">${card(INDIA_POST, INDIA_TITLE, INDIA_DESCRIPTION)}</ul></section>
<section class="pg-sec pg-list"><h2>Guides</h2><ul class="led">${cards("guide")}</ul></section>
<section class="pg-sec pg-list"><h2>Comparisons</h2><ul class="led">${cards("alternative")}</ul></section>`,
      },
      origin,
    ),
  );
}

const INDIA_TITLE = "Remote design jobs you can get from India";
const INDIA_DESCRIPTION =
  "Which remote design jobs actually accept people in India, from real postings, and what to check before you apply.";

function renderIndiaPost(catalogue: SeoCatalogue, origin: string): Response {
  const india = SEO_PLACES.find((place) => place.slug === "remote-india")!;
  const design = [...catalogue.roles.values()].filter((role) => role.design);
  const byId = new Map<string, CatalogueJob>();
  for (const role of design)
    for (const job of catalogue.jobsByRole.get(role.slug) ?? [])
      if (job.workplace_type === "remote") byId.set(job.id, job);
  const remote = [...byId.values()].sort(
    (a, b) => b.first_seen_at.getTime() - a.first_seen_at.getTime(),
  );
  const open = remote.filter(india.matches);
  const unclear = remote.filter(
    (job) => job.remote_eligibility === "unknown" && !india.matches(job),
  ).length;
  const elsewhere = remote.length - open.length - unclear;
  const table = open.length
    ? `<div class="pg-table"><table><thead><tr><th scope="col">Job</th><th scope="col">Company</th><th scope="col">Where</th><th scope="col">Found</th></tr></thead><tbody>${open
        .slice(0, 15)
        .map(
          (job) =>
            `<tr><th scope="row"><a href="${esc(jobPath(job))}">${esc(cleanJobTitle(job.title))}</a></th><td>${esc(job.company_name)}</td><td>${esc(cataloguePlaceText(job))}</td><td>${daysAgo(job.first_seen_at)}</td></tr>`,
        )
        .join("")}</tbody></table></div>`
    : `<p>None today. This changes as companies post new jobs.</p>`;
  return htmlResponse(
    renderPage(
      {
        path: INDIA_POST,
        title: INDIA_TITLE,
        description: INDIA_DESCRIPTION,
        crumbs: [
          { name: "Blog", path: "/blog" },
          { name: INDIA_TITLE, path: INDIA_POST },
        ],
        h1: INDIA_TITLE,
        lead: `Of the ${plural(remote.length, "remote design job")} we can see today, ${open.length.toLocaleString("en-US")} ${open.length === 1 ? "is" : "are"} open to people in India. The word “remote” on its own tells you very little, so check the country first.`,
        body: `<section class="pg-sec"><h2>Open to India right now</h2>${table}</section>
<dl class="pg-facts pg-row"><div><dt>Remote design jobs</dt><dd>${remote.length}</dd></div><div><dt>Open to India</dt><dd>${open.length}</dd></div><div><dt>Only other countries</dt><dd>${elsewhere}</dd></div><div><dt>Company doesn’t say</dt><dd>${unclear}</dd></div></dl>
<section class="pg-sec pg-text"><h2>Remote is like “free delivery”</h2><div class="pg-in"><p>A shop writes “free delivery” on the door. You order, and then you read the small line: within 5 km. A remote job works the same way. It is remote, but often only inside one country, because of tax, contracts and working hours.</p><p>So we read what each company says about where you can live, and count a job as open to India only when the company names India, says worldwide, or lists the job in India.</p></div></section>
<section class="pg-sec pg-text"><h2>What to check before you apply</h2><div class="pg-in"><ul><li>Look for a list of countries near the top or the very end of the post.</li><li>“Must be authorised to work in the US” means no, even when the job says remote.</li><li>Check the hours. Four hours of overlap with New York means working until about 11:30 at night in India for part of the year.</li><li>Ask how you would be hired: as an employee through a local company, or as a contractor who pays their own tax.</li><li>If the post says nothing, send one short question before you spend an evening on the application.</li></ul></div></section>
${linkList(
  "See the live lists",
  [
    rolePage(catalogue, "product-designer", india)!,
    rolePage(catalogue, "ux-designer", india)!,
    rolePage(
      catalogue,
      "product-designer",
      SEO_PLACES.find((place) => place.slug === "bengaluru")!,
    )!,
  ].map((page) => ({
    href: page.path,
    label: pageLabel(page),
    count: page.jobs.length,
  })),
)}
<p class="pg-updated">Numbers updated ${today()}</p>`,
        ogType: "article",
        jsonLd: [
          articleJsonLd(
            INDIA_POST,
            INDIA_TITLE,
            INDIA_DESCRIPTION,
            new Date().toISOString().slice(0, 10),
            origin,
          ),
        ],
      },
      origin,
    ),
  );
}

const STATIC_PATHS = new Set([
  "/jobs",
  "/about",
  "/how-it-works",
  "/blog",
  INDIA_POST,
  "/guides/why-am-i-not-seeing-enough-jobs",
  "/guides/best-job-sites-for-designers",
  "/guides/find-jobs-before-linkedin",
  "/alternatives/hiring-cafe",
  "/alternatives/wellfound",
]);

/** Pages this module renders whole (not the app). */
export function isSeoPagePath(path: string): boolean {
  return (
    path === "/llms.txt" ||
    STATIC_PATHS.has(path) ||
    path === "/guides" ||
    /^\/(blog|guides|alternatives)\/[^/.]+$/.test(path) ||
    /^\/jobs\/[^/.]+\/[^/.]+$/.test(path)
  );
}

export const SEO_STATIC_PATHS = [...STATIC_PATHS];

/** The 404 page. Needs no database. */
export function notFound(origin: string, path: string): Response {
  return htmlResponse(
    renderPage(
      {
        path,
        title: "Page not found",
        description: "This page isn’t on ApplyStraight.",
        crumbs: [{ name: "Page not found", path }],
        h1: "This page isn’t here",
        lead: "The address may have a typing mistake. Start from the list of roles instead.",
        body: linkList("Try these", [
          { href: "/", label: "Home" },
          { href: "/jobs", label: "All roles" },
          { href: "/blog", label: "Guides" },
          { href: "/pricing", label: "Pricing" },
        ]),
        index: false,
      },
      origin,
    ),
    404,
  );
}

const redirect = (origin: string, path: string) =>
  new Response(null, {
    status: 301,
    headers: { Location: `${origin}${path}` },
  });

/** The page for a path, or null for the app and job pages to answer. */
export async function renderSeoPage(
  pool: Pool,
  path: string,
  origin: string,
): Promise<Response | null> {
  const roleLike =
    /^\/jobs\/[^/]+(\/[^/]+)?$/.test(path) &&
    !/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(path);
  if (!roleLike && !isSeoPagePath(path)) return null;
  if (path === "/guides") return redirect(origin, "/blog");

  const catalogue = await getSeoCatalogue(pool);
  if (roleLike) {
    const page = findRolePage(catalogue, path);
    if (page) return renderRolePage(catalogue, page, origin);
    if (path !== path.toLowerCase())
      return findRolePage(catalogue, path.toLowerCase())
        ? redirect(origin, path.toLowerCase())
        : notFound(origin, path);
    // One page for UI/UX, and a level needs a place.
    if (path === "/jobs/ui-ux-designer")
      return redirect(origin, "/jobs/ux-designer");
    const remote = path.split("/").length === 3 ? `${path}/remote` : null;
    if (remote && findRolePage(catalogue, remote))
      return redirect(origin, remote);
    return notFound(origin, path);
  }

  const facts = siteFacts(catalogue);
  if (path === "/jobs") return renderJobsHub(catalogue, origin);
  if (path === "/blog") return renderBlog(facts, origin);
  if (path === INDIA_POST) return renderIndiaPost(catalogue, origin);
  if (path === "/llms.txt")
    return new Response(
      renderLlmsTxt(
        facts,
        origin,
        topRolePages(catalogue).map((page) => ({
          label: pageLabel(page),
          path: page.path,
          count: page.jobs.length,
        })),
      ),
      { headers: { "Content-Type": "text/plain; charset=utf-8" } },
    );
  const article = siteArticles(facts).find((item) => item.path === path);
  return article ? renderArticle(article, origin) : notFound(origin, path);
}

/** 20 pages for llms.txt: design pages first, then the biggest roles. */
export function topRolePages(catalogue: SeoCatalogue, limit = 20): RolePage[] {
  const pages = indexedRolePages(catalogue);
  const design = pages.filter((page) => page.role.design).slice(0, limit / 2);
  const rest = pages.filter((page) => !page.role.design);
  return [...design, ...rest].slice(0, limit);
}

/** Rounded down to whole thousands, so it is never more than the real count. */
export const roundedCount = (count: number) =>
  count >= 1000 ? `${Math.floor(count / 1000)}K+` : String(count);

/**
 * Puts the careers pages checked in the last 24 hours into the homepage file:
 * "13K+", and "15K+" by itself once 15,000 were. Without a count (a local copy
 * that checks none, or no answer from the database) the file's own text stays.
 * The jobs, roles and prices on the homepage come from homepage-jobs.ts.
 */
export function fillHomepage(html: string, catalogue: SeoCatalogue): string {
  const { checkedToday } = catalogue;
  if (!checkedToday) return html;
  return html.replace(
    /<!--seo:count-->[\s\S]*?<!--\/seo:count-->/,
    () =>
      `<strong>${roundedCount(checkedToday)}</strong> pages checked in the last 24 hours`,
  );
}

const ICON = (d: string, attrs = "") =>
  `<svg viewBox="0 0 256 256"${attrs}><path d="${d}"/></svg>`;

const starRow = (stars: number) =>
  `<p class="stars" role="img" aria-label="${stars} out of 5 stars">${ICON(starFilled).repeat(stars)}${ICON(star, ' class="off"').repeat(5 - stars)}</p>`;

const reviewItem = ({ stars, text, name, role }: Review) =>
  `<li>${starRow(stars)}<blockquote>${esc(text)}</blockquote><p class="by"><strong>${esc(name)}</strong>${role ? `<span>${esc(role)}</span>` : ""}</p></li>`;

/** The review strip on the homepage; empty text while there are no reviews. */
export const renderReviews = (reviews: Review[]): string =>
  reviews.length
    ? `<ul class="reviews" aria-label="Reviews">${reviews.map(reviewItem).join("")}</ul>`
    : "";

const testimonialCard = (item: Testimonial) => {
  const { title, text, name, role, field, photo } = item;
  return `<li>${ICON(quote, ' class="q" aria-hidden="true"')}${
    title ? `<h3>${esc(title)}</h3>` : ""
  }<blockquote>${esc(text)}</blockquote><div class="t-by"><span class="avatar">${
    photo
      ? `<img src="${esc(photo)}" alt="" width="44" height="44" loading="lazy">`
      : ICON(user, ' aria-hidden="true"')
  }</span><p class="by"><strong>${esc(name)}</strong>${role ? `<span>${esc(role)}</span>` : ""}</p>${field ? `<span class="t-field">${esc(field)}</span>` : ""}</div></li>`;
};

const COLUMNS = 3;
/** From this many on the columns move; fewer stand still. */
const MOVING_FROM = 6;

/**
 * The testimonial section: three columns of cards at different heights. Empty
 * text while there are none. A moving column has its cards three times, so it
 * never ends; they are read out once.
 */
export const renderTestimonials = (quotes: Testimonial[]): string => {
  if (!quotes.length) return "";
  const moving = quotes.length >= MOVING_FROM;
  const columns = Array.from({ length: COLUMNS }, (_, column) =>
    quotes.filter((_, index) => index % COLUMNS === column),
  )
    .filter((items) => items.length)
    .map((items) => {
      const cards = items.map(testimonialCard).join("");
      const copy = moving ? `<ul aria-hidden="true">${cards}</ul>` : "";
      return `<div class="t-col"><ul>${cards}</ul>${copy}${copy}</div>`;
    })
    .join("");
  return `<section class="head t-sec" id="testimonials"><div class="wrap"><p class="label">Testimonials</p><h2>What people say.</h2><p>From people who look for jobs with ApplyStraight.</p>${
    quotes.some((item) => item.sample)
      ? '<p class="t-sample">Sample preview</p>'
      : ""
  }</div><div class="t-cols${moving ? " t-move" : ""}" role="group" aria-label="Testimonials" tabindex="0">${columns}</div></section>`;
};

/**
 * The homepage's words about the launch offer, while it is on
 * (src/shared/paywall.ts). marketing-site/index.html keeps the words without a
 * trial, so nothing has to be written again. tests/seo-pages.spec.ts fails when
 * a text here is no longer on the page.
 */
const FREE_ANSWER = (pricing: string) =>
  `Looking is free. You see every job with its full details, without an account. To apply, sign up for a ${TRIAL_DAYS}-day free trial, no credit card required. After that, the apply links come with Premium. See the plans on our ${pricing}. You can pay by card or UPI, and cancel anytime.`;
const PAID_ANSWER = (pricing: string) =>
  `Yes, looking is free. You see every job with the company’s name. The full details and the apply link come with Premium. See the plans on our ${pricing}. You can pay by card or UPI, and cancel anytime.`;
const HERO_BUTTON =
  '<a class="btn btn-lime btn-lg hero-btn" href="/onboarding/role">Find jobs</a>';
export const HOMEPAGE_TRIAL_TEXTS: ReadonlyArray<readonly [string, string]> = [
  ...["pricing page", '<a href="/pricing">pricing page</a>'].map(
    (pricing) => [PAID_ANSWER(pricing), FREE_ANSWER(pricing)] as const,
  ),
  [
    HERO_BUTTON,
    `${HERO_BUTTON}<p class="hero-sub"><strong>${PRICE_LINE}</strong></p>`,
  ],
];
const trialHomepage = (html: string) =>
  HOMEPAGE_TRIAL_TEXTS.reduce(
    (page, [paid, trial]) => page.replaceAll(paid, trial),
    html,
  );

export async function renderHomepage(
  pool: Pool,
  document: Response,
): Promise<Response> {
  if (!document.ok) return document;
  const text = await document.text();
  const html = (FREE_TRIAL_ON ? trialHomepage(text) : text)
    .replace("<!--reviews-->", () => renderReviews(REVIEWS))
    .replace("<!--testimonials-->", () =>
      renderTestimonials(TESTIMONIALS.filter((item) => !item.sample)),
    );
  // The homepage must open even when the database doesn't answer.
  const inTime = <T>(load: Promise<T>) =>
    Promise.race([
      load.catch(() => null),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000)),
    ]);
  const [catalogue, facts] = await Promise.all([
    inTime(getSeoCatalogue(pool)),
    inTime(homepageFacts(pool)),
  ]);
  const page = fillHomepageSections(html, facts);
  return htmlResponse(catalogue ? fillHomepage(page, catalogue) : page);
}
