import { readFile } from "node:fs/promises";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { buildJobPostingJsonLd } from "../server/customer/seo";
import { ACCOUNT_ROUTES, CUSTOMER_ROUTES } from "../src/shared/app-routes";
import { onboardingPaths } from "../src/shared/customer";
import { longDate, PAGE_UPDATED } from "../src/shared/page-dates";
import { GUIDE_LINKS } from "../src/shared/seo-text";
import { noHorizontalOverflow } from "./code-auth";
import { testOrigin } from "./qa-env";
import {
  planOfferText,
  planPriceText,
  PREMIUM_OFFER_TEXT,
  PREMIUM_PLANS,
} from "../src/shared/premium-plans";

// The server-rendered public pages (server/customer/seo-pages.ts).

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
    expect(html).not.toContain('href="/companies');
    expect(html).toContain("Popular searches");
    expect(sitemap).toContain(`<loc>${testOrigin}${path}</loc>`);
  }
  expect(titles.size).toBe(CONTENT_PAGES.length);
  expect(sitemap).not.toContain("/companies");
  expect(sitemap).not.toContain("/explore");
  expect((await request.get("/sitemaps/companies.xml")).status()).toBe(404);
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

test("llms.txt, and app pages that stay out of search engines", async ({
  request,
}) => {
  const llms = await request.get("/llms.txt");
  expect(llms.status()).toBe(200);
  expect(llms.headers()["content-type"]).toContain("text/plain");
  const text = await llms.text();
  expect(text).toMatch(/^# ApplyStraight\n\n> /);
  expect(text).toContain("/how-it-works");
  expect(text).not.toContain("/companies");

  for (const path of ["/explore", "/companies"])
    expect(await (await get(request, path)).text(), path).toContain(
      'content="noindex, follow"',
    );
  const pricing = await (await get(request, "/pricing")).text();
  expect(pricing).toContain('content="index, follow"');
  expect(pricing).toContain(PREMIUM_OFFER_TEXT);
  expect(text).toContain(PREMIUM_OFFER_TEXT);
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
  // The homepage has the prices as plain text; they must equal the ones in
  // src/shared/premium-plans.ts. Twice: the FAQ data and the visible answer.
  expect(html.split(PREMIUM_OFFER_TEXT)).toHaveLength(3);
  expect(html).toContain(`Premium is ${planPriceText("monthly")}.`);
  // The weekly and monthly boxes: "$1 for the first week", "Then $5 a week".
  const [first, then] = planOfferText("weekly", true).split(", then ");
  const pricing = html
    .slice(html.indexOf('id="pricing"'), html.indexOf('id="faq"'))
    .replace(/<[^>]+>/g, "");
  expect(pricing).toContain(first);
  expect(pricing).toContain(`Then ${then}`);
  expect(pricing).toContain(planPriceText("monthly"));
  const known = ["$0", "$1", "$5", planPriceText("monthly").split(" ")[0]];
  for (const [price] of html.matchAll(/\$\d+(?:\.\d\d)?/g))
    expect(known).toContain(price);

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

test("homepage search suggests roles only, without a request while typing", async ({
  page,
}) => {
  const roles = [
    ["Product manager", "/jobs/product-manager", 271, []],
    ["Product designer", "/jobs/product-designer", 63, ["ux ui designer"]],
    ["Software engineer", "/jobs/software-engineer", 561, ["swe"]],
  ];
  // The test database may have no jobs, so the page gets these roles.
  await page.route(
    (url) => url.pathname === "/",
    async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replace(
        /(id="roleData">)[\s\S]*?(<\/script>)/,
        (_, start, end) => start + JSON.stringify(roles) + end,
      );
      await route.fulfill({ response, body });
    },
  );
  await page.goto("/", { waitUntil: "networkidle" });
  const box = page.getByRole("combobox", { name: "Your role" });
  const options = page.getByRole("option");
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));

  await box.fill("prod");
  await expect(options).toHaveText([
    "Product manager271 jobs",
    "Product designer63 jobs",
  ]);
  await box.fill("swe");
  await expect(options).toHaveText(["Software engineer561 jobs"]);
  await box.fill("figma");
  await expect(options).toHaveCount(0);
  await expect(page.getByText("No role with that name.").first()).toBeVisible();
  expect(requests).toEqual([]);

  await box.fill("prod");
  await box.press("Escape");
  await expect(options).toHaveCount(0);
  await box.press("ArrowDown");
  await box.press("ArrowDown");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/jobs\/product-designer$/);

  // Any other text searches every job.
  await page.goto("/");
  await box.fill("figma");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/explore\?q=figma/);
});
const POLICY_PAGES = {
  "/pricing": "Looking is free. Premium lets you apply first.",
  "/terms": "Terms of Service",
  "/privacy": "Privacy Policy",
  "/refund-policy": "Refund and Cancellation Policy",
} as const;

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
    .filter((path) => path !== "/");
  expect(new Set(paths)).toEqual(
    new Set([...CONTENT_PAGES, ...Object.keys(POLICY_PAGES)]),
  );
  const home = await (await get(request, "/")).text();
  const links = hrefs(home);
  for (const path of paths) expect([...links], path).toContain(path);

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
      expect(await response.text(), path).toContain("noindex, follow");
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
  const build = (changes: Record<string, unknown>, days = 5) =>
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
        discovered_at: new Date(Date.now() - days * 86_400_000).toISOString(),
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
  expect(build({}, 1)).toBeNull();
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
