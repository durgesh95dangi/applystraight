import { expect, test, type APIRequestContext } from "@playwright/test";
import { noHorizontalOverflow } from "./code-auth";
import { testOrigin } from "./qa-env";
import {
  planOfferText,
  planPriceText,
  PREMIUM_OFFER_TEXT,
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
  expect(html).toContain(`Or pay weekly: ${planOfferText("weekly", true)}.`);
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
