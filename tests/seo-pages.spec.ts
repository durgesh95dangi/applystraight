import { readFile } from "node:fs/promises";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { buildJobPostingJsonLd } from "../server/customer/seo";
import { PRICE_LINE } from "../server/customer/homepage-jobs";
import {
  HOMEPAGE_TRIAL_TEXTS,
  renderReviews,
  renderTestimonials,
  roundedCount,
} from "../server/customer/seo-pages";
import {
  oneJobPerOpening,
  type CatalogueJob,
} from "../server/customer/seo-catalogue";
import { ACCOUNT_ROUTES, CUSTOMER_ROUTES } from "../src/shared/app-routes";
import { onboardingPaths } from "../src/shared/customer";
import { longDate, PAGE_UPDATED } from "../src/shared/page-dates";
import {
  FREE_TRIAL_ON,
  TRIAL_DAYS_SLOT,
  TRIAL_OFFER as OFFER,
} from "../src/shared/paywall";
import { REVIEWS, TESTIMONIALS } from "../src/shared/reviews";
import {
  GUIDE_LINKS,
  jobDocumentTitle,
  jobPageDescription,
} from "../src/shared/seo-text";
import { noHorizontalOverflow } from "./code-auth";
import { testOrigin } from "./qa-env";
import {
  planOfferText,
  PREMIUM_OFFER_TEXT,
  PREMIUM_PLANS,
} from "../src/shared/premium-plans";

// The server-rendered public pages (server/customer/seo-pages.ts).

/** Guides made of live numbers (server/customer/seo-data-pages.ts). */
const LIVE_GUIDES = [
  "/guides/companies-hiring-remotely-from-india",
  "/guides/design-jobs-today",
  "/guides/remote-jobs-with-salary",
  "/guides/designer-salary",
];

const CONTENT_PAGES = [
  "/jobs",
  "/about",
  "/how-it-works",
  "/blog",
  "/blog/remote-design-jobs-open-to-india",
  "/guides/why-am-i-not-seeing-enough-jobs",
  "/guides/best-job-sites-for-designers",
  "/guides/find-jobs-before-linkedin",
  "/alternatives/hiring-cafe",
  "/alternatives/wellfound",
  "/alternatives/remjobs",
  ...LIVE_GUIDES,
];

const get = (request: APIRequestContext, path: string) =>
  request.get(path, { headers: { accept: "text/html" }, maxRedirects: 0 });

const jsonLd = (html: string): Record<string, unknown>[] =>
  [
    ...html.matchAll(
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
    ),
  ].flatMap((match) => {
    const data = JSON.parse(match[1]);
    return data["@graph"] ?? [data];
  });

test("public pages: one title, description and canonical each, in the sitemap, no company links", async ({
  request,
}) => {
  const sitemap = await (await request.get("/sitemaps/static.xml")).text();
  const titles = new Set<string>();
  for (const path of CONTENT_PAGES) {
    const response = await get(request, path);
    expect(response.status(), path).toBe(200);
    const html = await response.text();
    const title = /<title>([^<]*)<\/title>/.exec(html)![1];
    expect(title.replaceAll("&amp;", "&").length, title).toBeLessThanOrEqual(
      60,
    );
    titles.add(title);
    const description = /name="description" content="([^"]*)"/.exec(html)![1];
    expect(description.length, path).toBeLessThanOrEqual(155);
    expect(html).toContain(`<link rel="canonical" href="${testOrigin}${path}"`);
    expect(html).not.toContain("noindex");
    // Only the live guides name companies, each with its own page.
    if (!LIVE_GUIDES.includes(path))
      expect(html).not.toContain('href="/companies');
    expect(html).toContain("Popular searches");
    expect(sitemap).toContain(`<loc>${testOrigin}${path}</loc>`);
  }
  expect(titles.size).toBe(CONTENT_PAGES.length);
  for (const path of ["/explore", "/companies"])
    expect(sitemap).toContain(`<loc>${testOrigin}${path}</loc>`);
  const index = await (await request.get("/sitemap.xml")).text();
  expect(index).toContain(`<loc>${testOrigin}/sitemaps/companies.xml</loc>`);
  const companies = await request.get("/sitemaps/companies.xml");
  expect(companies.status()).toBe(200);
  expect(await companies.text()).toContain("<urlset");
});

test("role pages: thin ones are not indexed, wrong addresses are 404, old forms redirect", async ({
  request,
}) => {
  // The test database has few or no brand designer jobs in Pune.
  const thin = await get(request, "/jobs/brand-designer/pune");
  expect(thin.status()).toBe(200);
  expect(await thin.text()).toContain('content="noindex, follow"');
  expect(await (await request.get("/sitemaps/roles.xml")).text()).not.toContain(
    "/jobs/brand-designer/pune",
  );

  for (const path of [
    "/jobs/not-a-role",
    "/jobs/product-designer/mars",
    "/blog/not-a-post",
  ])
    expect((await get(request, path)).status(), path).toBe(404);

  const uiux = await get(request, "/jobs/ui-ux-designer");
  expect(uiux.status()).toBe(301);
  expect(uiux.headers().location).toBe(`${testOrigin}/jobs/ux-designer`);
});

test("role pages: one address each, a dated answer, and the same answers in the data", async ({
  request,
}) => {
  for (const [short, path] of [
    ["/jobs/remote-product-designer", "/jobs/product-designer/remote"],
    [
      "/jobs/remote-software-engineer-india",
      "/jobs/software-engineer/remote-india",
    ],
    ["/jobs/software-engineer-jobs-in-pune", "/jobs/software-engineer/pune"],
    ["/jobs/product-designer-jobs-today", "/jobs/product-designer/today"],
    ["/jobs/remote-jobs-open-to-india", "/jobs/tech/remote-india"],
    ["/jobs/design-jobs-open-to-india", "/jobs/design/remote-india"],
    ["/jobs/design-jobs-bengaluru", "/jobs/design/bengaluru"],
    ["/jobs/remote-react-developer", "/jobs/react-developer/remote"],
  ]) {
    const response = await get(request, short);
    expect(response.status(), short).toBe(301);
    expect(response.headers().location, short).toBe(testOrigin + path);
    expect((await get(request, path)).status(), path).toBe(200);
  }

  const html = await (await get(request, "/jobs/tech")).text();
  const day = longDate(new Date().toISOString().slice(0, 10));
  expect(html).toContain(`As of ${day}, ApplyStraight lists `);
  const faq = jsonLd(html).find((item) => item["@type"] === "FAQPage")!;
  const text = words(html);
  for (const item of faq.mainEntity as Array<{
    name: string;
    acceptedAnswer: { text: string };
  }>) {
    expect(text).toContain(item.name);
    expect(text).toContain(item.acceptedAnswer.text);
  }
  // Its button opens the app's own list of the same jobs, after sign-up.
  if (FREE_TRIAL_ON) expect(html).toContain("/signup?next=%2Fexplore");
  // One count everywhere: the page, and the list in the app.
  const listed = Number(
    /<title>([\d,]+) tech jobs/.exec(html)![1].replace(",", ""),
  );
  const feed = await (await request.get("/api/jobs?discovered=any")).json();
  expect(listed).toBe(feed.total);
});

test("an opening posted once per city is one job, with all its places", () => {
  const job = (id: string, city: string, minutes: number) =>
    ({
      id,
      title: "Engineer",
      roles: ["software-engineer"],
      places: [["IN", city]],
      remote_countries: [],
      first_seen_at: new Date(Date.now() - minutes * 60_000),
    }) as unknown as CatalogueJob;
  const group = [{ id: "a" }, { id: "b" }];
  const { jobs, copies } = oneJobPerOpening(
    [job("a", "Pune", 1), job("b", "Chennai", 2), job("c", "Pune", 3)],
    new Map([
      ["a", group],
      ["b", group],
    ]),
  );
  expect(jobs.map((item) => [item.id, item.places])).toEqual([
    [
      "a",
      [
        ["IN", "Pune"],
        ["IN", "Chennai"],
      ],
    ],
    ["c", [["IN", "Pune"]]],
  ]);
  expect(copies.get("b")).toBe(jobs[0]);
});

test("llms.txt, and the job list and companies are open to search engines", async ({
  page,
  request,
}) => {
  const llms = await request.get("/llms.txt");
  expect(llms.status()).toBe(200);
  expect(llms.headers()["content-type"]).toContain("text/plain");
  const text = await llms.text();
  expect(text).toMatch(/^# ApplyStraight\n\n> /);
  expect(text).toContain("/how-it-works");
  expect(text).not.toContain(`${testOrigin}/companies`);
  for (const path of LIVE_GUIDES) expect(text).toContain(path);

  for (const path of ["/explore", "/companies"])
    for (const address of [path, `${path}?q=designer`]) {
      const html = await (await get(request, address)).text();
      // A search is a version of the page, not a page of its own.
      expect(html, address).toContain(
        `name="robots" content="${address === path ? "index" : "noindex"}, follow"`,
      );
      expect(html, address).toContain(
        `<link rel="canonical" href="${testOrigin}${path}"`,
      );
      // The list is in the HTML of the plain address only.
      expect(html.includes('id="page-data"'), address).toBe(address === path);
      expect(/<h1[\s>]/.test(html), address).toBe(address === path);
    }
  // A campaign link is the plain page.
  expect(
    await (await get(request, "/explore?utm_source=x")).text(),
  ).not.toContain("noindex");
  // Google runs our scripts but may not open /api/: no error, still indexed.
  await page.route("**/api/**", (route) => route.abort());
  for (const path of ["/explore", "/companies"]) {
    await page.goto(path);
    await page.waitForFunction(() => {
      const first = document.querySelector("#root > *");
      return (
        first && Object.keys(first).some((key) => key.startsWith("__react"))
      );
    });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForTimeout(500);
    await expect(page.getByText(/^Unable to load/)).toHaveCount(0);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "index, follow",
    );
  }
  await page.goto("/explore?q=designer");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    "noindex, follow",
  );
  const pricing = await (await get(request, "/pricing")).text();
  expect(pricing).toContain('content="index, follow"');
  for (const offer of [
    PREMIUM_OFFER_TEXT,
    ...(FREE_TRIAL_ON ? ["14-day free trial"] : []),
  ]) {
    expect(pricing).toContain(offer);
    expect(text).toContain(offer);
  }
  // Every page has the number, not the slot it is written into.
  for (const path of ["/", "/explore", "/llms.txt", ...ALL_PAGES()])
    expect(await (await get(request, path)).text(), path).not.toContain(
      TRIAL_DAYS_SLOT,
    );
});

test("homepage: FAQ data equals the visible answers, role links and live count are in the HTML", async ({
  page,
  request,
}) => {
  const html = await (await get(request, "/")).text();
  const data = jsonLd(html);
  expect(data.map((item) => item["@type"])).toEqual([
    "WebSite",
    "Organization",
    "FAQPage",
  ]);
  expect(html).toContain('href="/jobs"');
  expect(html).not.toMatch(/\$15|\$20|\$25|coming soon/i);
  // The price in one line (Durga, 2 Jan 2027), with the numbers of the plans.
  expect(html).toContain(PRICE_LINE.replaceAll(TRIAL_DAYS_SLOT, "14"));
  const { monthly, weekly } = PREMIUM_PLANS;
  const prices = new Set(["0", String(monthly.usd), String(weekly.usd)]);
  for (const [, price] of html.matchAll(/\$(\d+(?:\.\d\d)?)/g))
    expect(prices).toContain(price);
  // No slot is left empty or unfilled.
  expect(html).not.toMatch(/<!--home:|\{\{/);
  for (const id of ["why-not-linkedin", "plans"])
    expect(html).toContain(`id="${id}"`);
  expect(html).toContain('<a href="/pricing">Pricing</a>');
  // No free trial any more (Durga, 29 Dec 2026), here or on any public page,
  // but for the launch offer while it is on.
  if (FREE_TRIAL_ON) {
    const source = await readFile("marketing-site/index.html", "utf8");
    for (const [paid, trial] of HOMEPAGE_TRIAL_TEXTS) {
      expect(source).toContain(paid);
      expect(html).toContain(trial.replaceAll(TRIAL_DAYS_SLOT, "14"));
    }
  }
  for (const path of FREE_TRIAL_ON ? [] : ["/", ...ALL_PAGES()])
    expect(await (await get(request, path)).text(), path).not.toMatch(
      /free trial|days free|free for \d+ days|no card needed|no credit card/i,
    );
  if (!FREE_TRIAL_ON)
    expect(await (await request.get("/llms.txt")).text()).not.toMatch(/trial/i);

  await page.goto("/");
  const visible = await page
    .locator("#faq details")
    .evaluateAll((items) =>
      items.map((item) => [
        item.querySelector("summary")!.textContent!.trim(),
        item.querySelector("p")!.textContent!.trim(),
      ]),
    );
  const faq = data[2].mainEntity as Array<{
    name: string;
    acceptedAnswer: { text: string };
  }>;
  expect(faq.map((item) => [item.name, item.acceptedAnswer.text])).toEqual(
    visible,
  );
  expect(await noHorizontalOverflow(page)).toBe(true);
  for (const path of ["/jobs", "/alternatives/wellfound"]) {
    await page.goto(path);
    expect(await noHorizontalOverflow(page), path).toBe(true);
  }
});

test("homepage: reviews show only when there are real ones, every problem has a fix", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".hero .reviews li")).toHaveCount(REVIEWS.length);
  await expect(
    page.locator("#testimonials ul:not([aria-hidden]) li"),
  ).toHaveCount(TESTIMONIALS.length);
  // Made-up ones never leave `npm run dev`.
  expect(TESTIMONIALS.some((item) => item.sample)).toBe(false);
  expect(await page.content()).not.toMatch(/sample preview/i);
  await expect(page.locator(".side-no li")).toHaveCount(3);
  await expect(page.locator(".side-yes li")).toHaveCount(3);
  await expect(page.locator(".live")).toContainText(
    /pages? checked in the last 24 hours/,
  );
  expect([640, 13_460, 14_999, 15_000].map(roundedCount)).toEqual([
    "640",
    "13K+",
    "14K+",
    "15K+",
  ]);
  expect(renderReviews([])).toBe("");
  expect(renderTestimonials([])).toBe("");
  // No rating given: no stars shown.
  expect(renderTestimonials([{ text: "Test", name: "A" }])).not.toContain(
    "stars",
  );
  // Fewer than 6 stand still. From 6 on they move, and are read out once.
  const quotes = (count: number) =>
    Array.from({ length: count }, (_, i) => ({ text: `Test ${i}`, name: "A" }));
  expect(renderTestimonials(quotes(3)).match(/class="t-col"/g)).toHaveLength(3);
  expect(renderTestimonials(quotes(5))).not.toContain("t-move");
  const moving = renderTestimonials(quotes(6));
  expect(moving).toContain("t-move");
  expect(
    moving.replace(/<ul aria-hidden="true">.*?<\/ul>/g, "").match(/<li>/g),
  ).toHaveLength(6);
  // No picture means a plain outline; a made-up entry is always marked.
  expect(moving).not.toMatch(/<img|Sample preview/);
  expect(
    renderTestimonials([{ text: "Test", name: "A", sample: true }]),
  ).toContain("Sample preview");
  const strip = renderReviews([{ stars: 4, text: "<b>Test</b>", name: "A" }]);
  expect(strip).toContain('aria-label="4 out of 5 stars"');
  expect(strip.match(/class="off"/g)).toHaveLength(1);
  expect(strip).toContain("&lt;b&gt;Test");
});

test("homepage: every button for finding jobs opens the quiz", async ({
  page,
}) => {
  await page.goto("/");
  const targets = await page
    .getByRole("link", { name: "Find jobs", exact: true, includeHidden: true })
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  expect(targets.length).toBeGreaterThan(3);
  expect(new Set(targets)).toEqual(new Set(["/onboarding/role"]));
  await page
    .locator(".hero")
    .getByRole("link", { name: "Find jobs", exact: true })
    .click();
  await expect(page).toHaveURL(/\/onboarding\/role$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

const TRIAL_OFFER = OFFER.replace(TRIAL_DAYS_SLOT, "14");
const POLICY_PAGES = {
  "/pricing": FREE_TRIAL_ON
    ? TRIAL_OFFER
    : "Looking is free. Premium lets you apply.",
  "/terms": "Terms of Service",
  "/privacy": "Privacy Policy",
  "/refund-policy": "Refund and Cancellation Policy",
} as const;

const ALL_PAGES = () => [...CONTENT_PAGES, ...Object.keys(POLICY_PAGES)];

/** Visible words of some HTML, for comparing two copies of a page. */
const words = (html: string) =>
  html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&#x27;", "'")
    .replaceAll("&amp;", "&")
    .replace(/\s+/g, " ")
    .trim();

test("the homepage links every page in the static sitemap, and they all link back", async ({
  request,
}) => {
  const hrefs = (html: string) =>
    new Set(
      [...html.matchAll(/<a\b[^>]*? href="([^"]+)"/g)].map((match) => match[1]),
    );
  const sitemap = await (await request.get("/sitemaps/static.xml")).text();
  const paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((match) => new URL(match[1]).pathname)
    // The two lists of the app are in the sitemap, not in every footer.
    .filter((path) => !["/", "/explore", "/companies"].includes(path));
  expect(new Set(paths)).toEqual(
    new Set([...CONTENT_PAGES, ...Object.keys(POLICY_PAGES)]),
  );
  const home = await (await get(request, "/")).text();
  const links = hrefs(home);
  for (const path of [...paths, "/explore", "/companies"])
    expect([...links], path).toContain(path);

  // The footer calls each guide by the guide's own heading.
  const footer = home.slice(home.indexOf("<footer"));
  for (const [path, label] of GUIDE_LINKS) {
    expect(footer).toContain(`<a href="${path}">${label}</a>`);
    expect(await (await get(request, path)).text()).toContain(
      `<h1>${label}</h1>`,
    );
  }
  for (const path of paths) {
    const response = await get(request, path);
    expect(response.status(), path).toBe(200);
    const found = [...hrefs(await response.text())];
    expect(found, path).toContain("/");
    for (const other of paths) expect(found, path).toContain(other);
  }
  // Nothing in the homepage's footer is a dead end.
  for (const path of hrefs(footer))
    if (path.startsWith("/"))
      expect((await get(request, path)).status(), path).toBe(200);
});

test("unknown addresses are a real 404; every screen in the router still opens", async ({
  page,
  request,
}) => {
  for (const path of [
    "/no-such-page-xyz",
    "/no-such-page-xyz/deeper",
    "/profile/nothing",
    "/onboarding/nothing",
    "/Pricing",
  ]) {
    const response = await get(request, path);
    expect(response.status(), path).toBe(404);
    const html = await response.text();
    expect(html).toContain("<h1>This page isn’t here</h1>");
    expect(html).toContain('content="noindex, follow"');
    expect(html).toContain('href="/jobs"');
  }

  // The routes as written in the two routers.
  const app = await readFile("src/App.tsx", "utf8");
  const customer = await readFile("src/customer/CustomerApp.tsx", "utf8");
  const written = [...(app + customer).matchAll(/path="(\/[^"*:]*)"/g)].map(
    (match) => match[1],
  );
  expect(written.length).toBeGreaterThan(20);
  const known = [...ACCOUNT_ROUTES, ...CUSTOMER_ROUTES];
  const routes = new Set([
    ...known,
    ...written,
    ...Object.values(onboardingPaths),
    "/jobs",
  ]);
  const forSearch = new Set(["/", "/jobs", ...Object.keys(POLICY_PAGES)]);
  const appOnly = ["/explore", "/companies"];
  for (const path of routes) {
    const response = await get(request, path);
    expect(response.status(), path).toBe(200);
    const robots = response.headers()["x-robots-tag"];
    if (forSearch.has(path)) expect(robots, path).toBeUndefined();
    else if (appOnly.includes(path))
      expect(await response.text(), path).not.toContain("noindex");
    else {
      expect(robots, path).toBe("noindex");
      expect(known, path).toContain(path);
    }
  }
  expect((await get(request, "/admin/login")).headers()["x-robots-tag"]).toBe(
    "noindex",
  );

  await page.goto("/no-such-page-xyz");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await noHorizontalOverflow(page)).toBe(true);
});

test("pricing and policy pages: the HTML has the same words the app shows", async ({
  browser,
  page,
  request,
}) => {
  // The app without its first answers, as the server draws it.
  await page.route("**/api/**", () => {});
  const plain = await browser.newContext({ javaScriptEnabled: false });
  const reader = await plain.newPage();
  for (const [path, heading] of Object.entries(POLICY_PAGES)) {
    const html = await (await get(request, path)).text();
    expect(html.match(/<h1[\s>]/g), path).toHaveLength(1);
    // Controls that need the app take no clicks before it is there.
    expect(html).not.toMatch(/<input(?! inert)/);
    expect(html).not.toMatch(/<button(?! inert)[^>]* role="radio"/);
    const body = /<div id="root">([\s\S]*)<\/div>\s*<script/.exec(html)![1];
    expect(body).toContain(
      longDate(PAGE_UPDATED[path as keyof typeof PAGE_UPDATED]),
    );
    await page.goto(path);
    await expect(page.locator(".customer-shell h1")).toHaveText(heading);
    // Wait until React owns the page, not the server's copy.
    await page.waitForFunction(() =>
      Object.keys(document.querySelector(".customer-shell")!).some((key) =>
        key.startsWith("__react"),
      ),
    );
    expect(words(await page.locator("#root").innerHTML()), path).toBe(
      words(body),
    );
    await reader.goto(testOrigin + path);
    await expect(reader.locator("h1")).toHaveText(heading);
  }
  await plain.close();

  const pricing = await (await get(request, "/pricing")).text();
  const text = words(pricing);
  for (const id of ["monthly", "weekly"] as const)
    expect(text).toContain(planOfferText(id, true));
  const product = jsonLd(pricing).find((item) => item["@type"] === "Product")!;
  expect(
    (product.offers as Array<{ name: string; price: number }>).map((offer) => [
      offer.name,
      offer.price,
    ]),
  ).toEqual([
    ["Monthly", PREMIUM_PLANS.monthly.usd],
    ["Weekly", PREMIUM_PLANS.weekly.usd],
  ]);
});

test("favicon.ico is there, and sitemap dates are the pages' own", async ({
  request,
}) => {
  const icon = await request.get("/favicon.ico");
  expect(icon.status()).toBe(200);
  expect([...(await icon.body()).subarray(0, 4)]).toEqual([0, 0, 1, 0]);
  const sitemap = await (await request.get("/sitemaps/static.xml")).text();
  for (const [path, day] of Object.entries(PAGE_UPDATED))
    expect(sitemap).toContain(
      `<loc>${testOrigin}${path}</loc>\n    <lastmod>${day}</lastmod>`,
    );
});

test("job titles say where the job is, once and short", () => {
  const place = (city: string | null, country: string | null, raw = "") => ({
    city,
    state_or_region: null,
    country,
    original_location: raw,
  });
  const job = (
    locations: ReturnType<typeof place>[],
    more: Record<string, unknown> = {},
  ) => ({
    title: "Data Engineer",
    company_name: "Acme",
    workplace_type: "onsite",
    remote_label: null,
    locations,
    discovered_at: new Date().toISOString(),
    ...more,
  });
  const london = place("London", "United Kingdom");
  const paris = place("Paris", "France");
  const remote = { workplace_type: "remote" };
  for (const [input, title] of [
    [job([london]), "Data Engineer at Acme, London"],
    [job([]), "Data Engineer at Acme"],
    [job([place(null, "Spain")]), "Data Engineer at Acme, Spain"],
    [
      job([place("Singapore", "Singapore")]),
      "Data Engineer at Acme, Singapore",
    ],
    [
      job([place("Barcelona (hybrid)", "Spain")]),
      "Data Engineer at Acme, Barcelona",
    ],
    [
      job([place("Remote-Ohio", "United States of America")]),
      "Data Engineer at Acme, Ohio",
    ],
    [
      job([place("Hybrid", "United States of America")]),
      "Data Engineer at Acme, United States",
    ],
    [
      job([place("New York, New York", "United States")]),
      "Data Engineer at Acme, New York",
    ],
    [job([london, london]), "Data Engineer at Acme, London"],
    [job([london, paris]), "Data Engineer at Acme, London and Paris"],
    [
      job([london, paris, place("Rome", "Italy")]),
      "Data Engineer at Acme, London and 2 more places",
    ],
    [
      job([london], { title: "Data Engineer, London" }),
      "Data Engineer, London at Acme",
    ],
    [
      job([london], {
        ...remote,
        remote_label: "Remote, location limits not given",
      }),
      "Data Engineer at Acme, Remote (London)",
    ],
    [
      job([], { ...remote, remote_label: "Remote, United States of America" }),
      "Data Engineer at Acme, Remote, United States",
    ],
    [
      job([], {
        ...remote,
        title: "Remote Data Engineer",
        remote_label: "Remote, worldwide",
      }),
      "Remote Data Engineer at Acme, worldwide",
    ],
    [
      job([place("Pune", "India", "Pune, India")], {
        ...remote,
        remote_label: "Remote, India",
      }),
      "Data Engineer at Acme, Remote, India (Pune)",
    ],
    [
      job([place(null, "India", "India, Remote")], {
        ...remote,
        remote_label: "Remote, India",
      }),
      "Data Engineer at Acme, Remote, India",
    ],
    [
      job([place(null, "United Kingdom"), london]),
      "Data Engineer at Acme, London",
    ],
    [
      job([place("Asia Pacific Region", "Malaysia")]),
      "Data Engineer at Acme, Malaysia",
    ],
  ] as const) {
    expect(jobDocumentTitle(input)).toBe(title);
    expect(jobPageDescription(input)).toContain(`${title}. Found today`);
  }
});

test("JobPosting data: every place has a country, and no end date is made up", () => {
  type Job = Parameters<typeof buildJobPostingJsonLd>[0];
  const place = (city: string | null, country_code: string | null) => ({
    original_location: "",
    city,
    state_or_region: null,
    country: null,
    country_code,
    location_type: "city",
  });
  const build = (changes: Record<string, unknown>) =>
    buildJobPostingJsonLd(
      {
        id: "00000000-0000-4000-8000-000000000001",
        slug: "designer",
        title: "Designer",
        company_name: "Example",
        company_website_url: null,
        company_logo_url: null,
        description_text: "Design things.",
        description_html: null,
        apply_url: "https://example.test/apply",
        application_deadline: null,
        discovered_at: new Date(Date.now() - 5 * 86_400_000).toISOString(),
        last_checked_at: new Date().toISOString(),
        source_published_at: "2026-12-01T00:00:00.000Z",
        workplace_type: "onsite",
        employment_type: "full_time",
        remote_eligibility: "unknown",
        remote_eligible_countries: [],
        remote_eligible_regions: [],
        salary_ranges: [],
        locations: [place("London", "GB")],
        ...changes,
      } as unknown as Job,
      "https://example.test",
    );
  const office = build({})!;
  for (const field of [
    "title",
    "description",
    "datePosted",
    "hiringOrganization",
    "jobLocation",
  ])
    expect(office[field], field).toBeTruthy();
  expect(office).not.toHaveProperty("validThrough");
  // The company's own last day to apply, and nothing once it has passed.
  expect(
    build({ application_deadline: "2999-01-04T22:59:59.000Z" }),
  ).toMatchObject({ validThrough: "2999-01-04T22:59:59.000Z" });
  expect(
    build({ application_deadline: "2020-01-04T22:59:59.000Z" }),
  ).toBeNull();
  expect(build({ locations: [place("London", null)] })).toBeNull();

  const remote = { workplace_type: "remote", locations: [] };
  expect(build({ ...remote, remote_eligibility: "worldwide" })).toBeNull();
  expect(
    build({
      ...remote,
      remote_eligibility: "region_restricted",
      remote_eligible_regions: ["EMEA"],
    }),
  ).toBeNull();
  expect(
    build({
      ...remote,
      remote_eligibility: "country_restricted",
      remote_eligible_countries: ["IN"],
    }),
  ).toMatchObject({
    jobLocationType: "TELECOMMUTE",
    applicantLocationRequirements: [{ "@type": "Country", name: "India" }],
  });
});
