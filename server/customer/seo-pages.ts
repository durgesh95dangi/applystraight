import {
  fillHomepageSections,
  homepageFacts,
  PRICE_LINE,
} from "./homepage-jobs.ts";
import type { Pool } from "pg";
import { quote, star, starFilled, user } from "../../src/shared/icon-paths.ts";
import {
  REVIEWS,
  TESTIMONIALS,
  type Review,
  type Testimonial,
} from "../../src/shared/reviews.ts";
import {
  FREE_TRIAL_ON,
  TRIAL_DAYS,
  TRIAL_TITLE,
} from "../../src/shared/paywall.ts";
import { cleanJobTitle, cutText, daysAgo } from "../../src/shared/seo-text.ts";
import {
  capitalise,
  cataloguePlaceText,
  DESIGN_ROLES,
  findRolePage,
  getSeoCatalogue,
  GROUP_ORDER,
  indexedRolePages,
  isIndexed,
  levelPages,
  MIN_INDEXED_JOBS,
  pageLabel,
  peoplePhrase,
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
import { DATA_PAGES } from "./seo-data-pages.ts";
import {
  companiesOf,
  companyCounts,
  foundWithin,
  inIndia,
  jobItem,
  jobPath,
  jobPay,
  money,
  monthYear,
  n,
  numberBoxes,
  openToIndia,
  payOf,
  shortToday,
  tableHtml,
  today,
} from "./seo-stats.ts";
import {
  CHECKED_ON,
  CONTENT_UPDATED,
  renderLlmsTxt,
  siteArticles,
  type Article,
  type SiteFacts,
} from "./seo-content.ts";
import {
  button,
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

const PAGE_JOBS = 20;
const INDIA_POST = "/blog/remote-design-jobs-open-to-india";

export function siteFacts(catalogue: SeoCatalogue): SiteFacts {
  return {
    jobs: catalogue.jobs.length,
    week: foundWithin(catalogue.jobs, 7),
    companies: catalogue.companies,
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

/** Pages where "open to India" says something: no place, or remote anywhere. */
const asksAboutIndia = ({ place }: RolePage) =>
  !place || ["remote", "remote-worldwide"].includes(place.slug);

const INDIA_RULE =
  "We count a remote job only when the company names India, says worldwide, or lists the job in India.";

/** "remote product designers in India": for "Which companies are hiring ...?" */
const hiredPeople = (page: RolePage) =>
  `${peoplePhrase(page)}${
    page.place?.kind === "today"
      ? ""
      : page.place?.slug === "remote-india"
        ? " in India"
        : placePhrase(page)
  }`;

function roleFaqs(page: RolePage): Faq[] {
  const { jobs, place } = page;
  if (!jobs.length) return [];
  const people = hiredPeople(page);
  const phrase = `${rolePhrase(page)} jobs${placePhrase(page)}`;
  const week = foundWithin(jobs, 7);
  const day = foundWithin(jobs, 1);
  const pay = payOf(jobs)[0];
  const faqs: Faq[] = [
    place?.kind === "today"
      ? {
          q: `How many new ${rolePhrase(page)} jobs are there today?`,
          a: `We found ${n(jobs.length)} in the 24 hours before this page was made on ${today()}. A job counts from the moment we first see it on the company’s careers page.`,
        }
      : {
          q: `How many ${phrase} are there right now?`,
          a: `ApplyStraight lists ${n(jobs.length)} on ${today()}, from ${plural(companiesOf(jobs).length, "company").replace(/companys$/, "companies")}. ${week ? `${n(week)} ${week === 1 ? "was" : "were"} found in the last 7 days, and ${n(day)} in the last 24 hours.` : `The newest was found ${daysAgo(jobs[0].first_seen_at)}.`}`,
        },
    {
      q: `Which companies are hiring ${people}${place?.kind === "today" ? " today" : ""}?`,
      a: `${companiesOf(jobs).length === 1 ? "Right now it’s" : "The ones with the most jobs here are"} ${companyCounts(jobs)}. The list changes as companies add and close jobs.`,
    },
  ];
  if (asksAboutIndia(page)) {
    const open = jobs.filter(openToIndia).length;
    const office = jobs.filter((job) => inIndia(job) && !openToIndia(job));
    faqs.push({
      q: "Are any of these jobs open to people in India?",
      a: `${open ? `Yes. ${n(open)} of the ${n(jobs.length)} ${open === 1 ? "is a remote job" : "are remote jobs"} open to India.` : "No remote job here is open to India today."}${office.length ? ` ${n(office.length)} more ${office.length === 1 ? "is" : "are"} at an office in India.` : ""} ${INDIA_RULE}`,
    });
  }
  faqs.push({
    q: `What do ${phrase} pay?`,
    a: pay
      ? `${n(pay.count)} of the ${n(jobs.length)} jobs here give yearly pay in ${pay.currency}. They run from ${money(pay.currency, pay.low)} to ${money(pay.currency, pay.high)}, and the middle one is ${money(pay.currency, pay.middle)}. The others don’t, so ask in the first call.`
      : "Too few companies here say what they pay, so we can’t give a fair number. Ask in the first call.",
  });
  // Once per role, not on each of its places.
  if (!place && !page.level)
    faqs.push({
      q: "How is this different from LinkedIn?",
      a: "Every job here comes from the company’s own careers page, and the newest is always at the top. No company can pay to be higher. On LinkedIn, promoted jobs can show at the top of the results. You apply on the company’s own site.",
    });
  return faqs;
}

const CITY_FILTER: Record<string, string> = {
  bengaluru: "Bengaluru",
  hyderabad: "Hyderabad",
  pune: "Pune",
  mumbai: "Mumbai",
  chennai: "Chennai",
};

/** The app's job list with this role and place already picked, any date. */
function exploreLink({ role, place }: RolePage) {
  // These two are found by title; the app has no such role to pick.
  if (["design-lead", "brand-designer"].includes(role.slug))
    return "/explore?pick=role";
  const params = [
    role.slug === "react-developer"
      ? "q=react"
      : role.slug === "design"
        ? `role=${DESIGN_ROLES.join(",")}`
        : role.slug === "tech"
          ? ""
          : `role=${role.slug}`,
    place?.kind === "remote" ? "workplace=remote" : "",
    place && (place.slug.endsWith("india") || CITY_FILTER[place.slug])
      ? "country=IN"
      : "",
    place && CITY_FILTER[place.slug] ? `city=${CITY_FILTER[place.slug]}` : "",
    `discovered=${place?.kind === "today" ? "24h" : "any"}`,
  ];
  return `/explore?${params.filter(Boolean).join("&")}`;
}

/** Sign up, then the app's list of this page's jobs. */
const trialCta = (page: RolePage) =>
  FREE_TRIAL_ON
    ? {
        href: `/signup?next=${encodeURIComponent(exploreLink(page))}`,
        label: TRIAL_TITLE,
      }
    : { href: exploreLink(page), label: "See these jobs" };

function roleLead(page: RolePage): string {
  const { jobs, place } = page;
  const phrase = `${rolePhrase(page)} ${jobs.length === 1 ? "job" : "jobs"}${placePhrase(page)}`;
  if (!jobs.length)
    return place?.kind === "today"
      ? `We found no new ${rolePhrase(page)} jobs in the last 24 hours. New ones show up here as soon as we find them.`
      : `There are no ${rolePhrase(page)} jobs${placePhrase(page)} on the careers pages we read today. New ones show up here as soon as we find them.`;
  if (place?.kind === "today")
    return `As of ${today()}, we found ${n(jobs.length)} new ${rolePhrase(page)} ${jobs.length === 1 ? "job" : "jobs"} on company careers pages in the last 24 hours.`;
  const week = foundWithin(jobs, 7);
  const day = foundWithin(jobs, 1);
  const india = asksAboutIndia(page) ? jobs.filter(openToIndia).length : 0;
  return [
    `As of ${today()}, ApplyStraight lists ${n(jobs.length)} ${phrase} from company careers pages.`,
    week
      ? `${n(week)} ${week === 1 ? "was" : "were"} found in the last 7 days${day ? `, ${n(day)} of them in the last 24 hours` : ""}.`
      : `The newest was found ${daysAgo(jobs[0].first_seen_at)}.`,
    india
      ? `${n(india)} ${india === 1 ? "is a remote job" : "are remote jobs"} open to India.`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
}

const toLink = (page: RolePage) => ({
  href: page.path,
  label: pageLabel(page),
  count: page.jobs.length,
});

function renderRolePage(
  catalogue: SeoCatalogue,
  page: RolePage,
  origin: string,
): Response {
  const { jobs, role, place } = page;
  const label = pageLabel(page);
  const phrase = `${rolePhrase(page)} ${jobs.length === 1 ? "job" : "jobs"}${placePhrase(page)}`;
  const count = n(jobs.length);
  const pay = payOf(jobs);
  const companies = companiesOf(jobs);
  const cta = trialCta(page);

  const facts: Array<[string, string]> = [
    ["Companies", n(companies.length)],
    [
      "Newest found",
      jobs.length ? capitalise(daysAgo(jobs[0].first_seen_at)) : "",
    ],
  ];
  if (!page.level) facts.push(["Senior or above", `${seniorShare(jobs)}%`]);
  if (pay[0])
    facts.push([
      `Middle of the pay, from ${plural(pay[0].count, "job")}`,
      `${money(pay[0].currency, pay[0].middle)} a year`,
    ]);

  const siblings = [...catalogue.roles.values()]
    .filter(
      (item) =>
        item.slug !== role.slug &&
        !item.collection &&
        (role.slug === "tech" || item.group === role.group),
    )
    .map((item) => rolePage(catalogue, item.slug, place))
    .filter((item): item is RolePage => item !== null && isIndexed(item))
    .sort((a, b) => b.jobs.length - a.jobs.length)
    .slice(0, 12);

  const hub = rolePage(catalogue, role.slug)!;
  const crumbs = [
    { name: "Jobs", path: "/jobs" },
    { name: pageLabel(hub), path: hub.path },
    ...(page.path !== hub.path ? [{ name: label, path: page.path }] : []),
  ];

  const boxes: Array<[string, number]> = [
    ["Listed now", jobs.length],
    ["Found in 7 days", foundWithin(jobs, 7)],
    ["Found in 24 hours", foundWithin(jobs, 1)],
    asksAboutIndia(page)
      ? ["Remote, open to India", jobs.filter(openToIndia).length]
      : ["Say what they pay", jobs.filter(jobPay).length],
  ];

  const body = `${
    jobs.length
      ? `${jobs.length >= MIN_INDEXED_JOBS ? numberBoxes(boxes) : ""}
<div class="pg-role"><section><h2>Newest ${esc(rolePhrase(page))} jobs${esc(placePhrase(page))}</h2>
<ul class="led">${jobs.slice(0, PAGE_JOBS).map(jobItem).join("")}</ul>
${jobs.length > PAGE_JOBS ? `<p class="pg-more">Showing the newest ${PAGE_JOBS} of ${count}. <a href="${esc(exploreLink(page))}">See the rest and filter them</a>.</p>` : ""}
${FREE_TRIAL_ON ? `<p class="pg-more">Every job is free to read. The apply links are free for your first ${TRIAL_DAYS} days, no card needed.</p><p class="pg-more">${button(cta.href, cta.label)}</p>` : ""}</section>
<dl class="pg-facts">${facts.map(([term, value]) => `<div><dt>${esc(term)}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl></div>`
      : ""
  }
${
  companies.length > 1
    ? linkList(
        `Companies hiring ${hiredPeople(page)}`,
        companies.slice(0, 12).map((company) => ({
          href: `/companies/${company.slug}`,
          label: company.name,
          count: company.count,
        })),
      )
    : ""
}
${
  pay.length
    ? `<section class="pg-sec"><h2>What these jobs pay</h2><div class="pg-in">${tableHtml(
        ["Currency", "Jobs", "Middle", "Lowest to highest"],
        pay.map((item) => [
          esc(item.currency),
          n(item.count),
          n(Math.round(item.middle)),
          `${n(Math.round(item.low))} to ${n(Math.round(item.high))}`,
        ]),
      )}<p class="pg-more">Yearly pay, as the companies wrote it on ${today()}. Jobs that don’t give it are not counted.</p></div></section>`
    : ""
}
${linkList(`More ${page.level ? `${page.level.slug} ` : ""}${role.noun} jobs`, placePages(catalogue, page).map(toLink))}
${role.design ? linkList("By level", levelPages(catalogue, page).map(toLink)) : ""}
${linkList(role.slug === "tech" ? "By role" : place ? `Other roles, ${place.name}` : `Other ${role.group.toLowerCase()} roles`, siblings.map(toLink))}
<p class="pg-updated">Updated ${today()}</p>`;

  const date = place?.kind === "today" ? shortToday() : monthYear();
  const title = jobs.length
    ? `${count} ${phrase} (${date})`
    : `${label} (${date})`;
  const description = !jobs.length
    ? cutText(roleLead(page))
    : place?.kind === "today"
      ? `${count} ${rolePhrase(page)} ${jobs.length === 1 ? "job" : "jobs"} found in the last 24 hours on company careers pages. You apply on the company’s site.`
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
        lead: roleLead(page),
        body,
        faqs: roleFaqs(page),
        index: isIndexed(page),
        searchHeader: true,
        cta,
      },
      origin,
    ),
  );
}

function renderJobsHub(catalogue: SeoCatalogue, origin: string): Response {
  const hubs = [...catalogue.roles.values()]
    .filter((role) => !role.collection)
    .map((role) => rolePage(catalogue, role.slug)!)
    .filter((page) => page.jobs.length > 0)
    .sort((a, b) => b.jobs.length - a.jobs.length);
  const indexed = indexedRolePages(catalogue);
  const at = (slug: string) =>
    indexed.filter((page) => page.place?.slug === slug && !page.level);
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
        lead: `As of ${today()}, ${plural(facts.jobs, "job")} from ${n(facts.companies)} companies. Pick a role and start with the newest.`,
        body: `${linkList(
          "All tech and design jobs",
          indexed
            .filter((page) => page.role.collection && !page.level)
            .map(toLink),
        )}
${GROUP_ORDER.map((group) =>
  linkList(group, hubs.filter((page) => page.role.group === group).map(toLink)),
).join("\n")}
${linkList("New today", at("today").slice(0, 12).map(toLink))}
${linkList("Remote, by role", at("remote").slice(0, 24).map(toLink))}
${linkList("Remote jobs open to India", at("remote-india").slice(0, 12).map(toLink))}
${linkList("Jobs in India", at("india").slice(0, 24).map(toLink))}
${linkList(
  "Design jobs by place",
  indexed
    .filter(
      (page) =>
        page.role.design &&
        !page.role.collection &&
        page.place !== null &&
        page.place.kind !== "today" &&
        !page.level,
    )
    .map(toLink),
)}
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
  published = CONTENT_UPDATED,
) => ({
  "@type": "Article",
  headline,
  description,
  datePublished: published,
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
    ? `<div class="pg-src"><p>Sources, checked on ${article.checkedOn ?? CHECKED_ON}:</p><ul>${article.sources.map((source) => `<li><a href="${esc(source.href)}" rel="noopener">${esc(source.label)}</a></li>`).join("")}</ul><p>Other sites’ names belong to their owners. ApplyStraight isn’t connected with them.</p></div>`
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
        article.published ?? CONTENT_UPDATED,
        origin,
        article.published,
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
        body: `<section class="pg-sec pg-list"><h2>From the data</h2><ul class="led">${card(INDIA_POST, INDIA_TITLE, INDIA_DESCRIPTION)}${DATA_PAGES.map((page) => card(page.path, page.h1, page.description)).join("")}</ul></section>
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
  "/alternatives/remjobs",
  ...DATA_PAGES.map((page) => page.path),
]);

/** Static addresses whose numbers change with the newest job. */
export const LIVE_PATHS = new Set([
  "/jobs",
  INDIA_POST,
  ...DATA_PAGES.map((page) => page.path),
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

/**
 * One address per page. The ways people write the same page go to it:
 * /jobs/remote-product-designer, /jobs/software-engineer-jobs-in-pune,
 * /jobs/product-designer-jobs-today, /jobs/remote-design-jobs-open-to-india.
 */
export function shortRoleAddress(
  catalogue: SeoCatalogue,
  path: string,
): string | null {
  const slug = /^\/jobs\/([a-z0-9-]+)$/.exec(path)?.[1];
  if (!slug) return null;
  const remote = slug.startsWith("remote-");
  let rest = remote ? slug.slice(7) : slug;
  let place = remote ? "remote" : null;
  if (/-open-to-india$/.test(rest)) {
    rest = rest.replace(/-open-to-india$/, "");
    place = "remote-india";
  } else {
    const end = SEO_PLACES.filter((item) => item.kind !== "remote").find(
      (item) => rest.endsWith(`-${item.slug}`),
    );
    if (end && remote && end.slug !== "india") return null;
    if (end) {
      rest = rest.slice(0, -end.slug.length - 1).replace(/-in$/, "");
      place = remote ? "remote-india" : end.slug;
    }
  }
  rest = rest.replace(/(^|-)jobs$/, "") || "tech";
  const page = findRolePage(
    catalogue,
    `/jobs/${rest}${place ? `/${place}` : ""}`,
  );
  return page && page.path !== path ? page.path : null;
}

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
    // One page for UI/UX.
    if (path === "/jobs/ui-ux-designer")
      return redirect(origin, "/jobs/ux-designer");
    const same = shortRoleAddress(catalogue, path);
    if (same) return redirect(origin, same);
    return notFound(origin, path);
  }

  const facts = siteFacts(catalogue);
  if (path === "/jobs") return renderJobsHub(catalogue, origin);
  if (path === "/blog") return renderBlog(facts, origin);
  if (path === INDIA_POST) return renderIndiaPost(catalogue, origin);
  const live = DATA_PAGES.find((page) => page.path === path);
  if (live) {
    const { lead, body, faqs } = live.build(catalogue);
    return htmlResponse(
      renderPage(
        {
          path,
          title: live.title,
          description: live.description,
          crumbs: [
            { name: "Guides", path: "/blog" },
            { name: live.h1, path },
          ],
          h1: live.h1,
          lead,
          body: `${body}\n<p class="pg-updated">Numbers updated ${today()}</p>`,
          faqs,
          ogType: "article",
          jsonLd: [
            articleJsonLd(
              path,
              live.title,
              live.description,
              new Date().toISOString().slice(0, 10),
              origin,
              live.published,
            ),
          ],
        },
        origin,
      ),
    );
  }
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
        DATA_PAGES,
        today(),
      ),
      { headers: { "Content-Type": "text/plain; charset=utf-8" } },
    );
  const article = siteArticles(facts).find((item) => item.path === path);
  return article ? renderArticle(article, origin) : notFound(origin, path);
}

/** Pages for llms.txt: everything together, design, the biggest roles, India. */
export function topRolePages(catalogue: SeoCatalogue): RolePage[] {
  const pages = indexedRolePages(catalogue).filter((page) => !page.level);
  const all = pages.filter((page) => page.role.collection);
  const roles = pages.filter((page) => !page.role.collection);
  const design = roles.filter((page) => page.role.design).slice(0, 10);
  const rest = roles.filter((page) => !page.role.design);
  return [
    ...all,
    ...design,
    ...rest.filter((page) => !page.place).slice(0, 15),
    ...rest.filter((page) => page.place?.slug === "remote").slice(0, 10),
    ...rest.filter((page) => page.place?.slug === "india").slice(0, 10),
  ];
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
