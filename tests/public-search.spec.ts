import { randomUUID } from "node:crypto";
import { expect, test, type BrowserContext } from "@playwright/test";
import { Pool } from "pg";
import { POPULAR_SEARCHES } from "../src/shared/seo-text";
import { noHorizontalOverflow } from "./code-auth";
import { testDatabasePort, testOrigin } from "./qa-env";

// The Dec 23 test of the live site: places in the search box, copies of one
// job, counts that match the list, tab titles and the role pages' header.

const db = new Pool({
  host: "127.0.0.1",
  port: testDatabasePort,
  user: "postgres",
  database: "postgres",
  password: process.env.DIRECTAPPLY_TEST_DB_PASSWORD,
});
test.beforeEach(async () => {
  await db.query('delete from directapply_auth."rateLimit"');
});
test.afterAll(() => db.end());

const headers = { origin: testOrigin };

async function signInAdmin(context: BrowserContext) {
  const email = `e2e-${randomUUID()}@example.test`;
  const password = `${randomUUID()}Aa1!`;
  const signup = await context.request.post("/api/auth/sign-up/email", {
    headers,
    data: { name: "Search Admin", email, password },
  });
  expect(signup.status()).toBe(200);
  await db.query(
    `update directapply_auth."user" set role='admin',"emailVerified"=true where id=$1`,
    [(await signup.json()).user.id],
  );
  const signin = await context.request.post("/api/auth/sign-in/email", {
    headers,
    data: { email, password },
  });
  expect(signin.status()).toBe(200);
}

async function addCompany(
  context: BrowserContext,
  name: string,
  host: string,
): Promise<{ id: string; slug: string; name: string }> {
  const response = await context.request.post("/api/admin/companies", {
    headers,
    data: {
      name,
      website_url: `https://${host}.example.test`,
      careers_url: `https://${host}.example.test/careers`,
      headquarters_country: "United States",
      status: "active",
    },
  });
  expect(response.status(), await response.text()).toBe(201);
  return response.json();
}

async function addJob(
  context: BrowserContext,
  job: {
    companyId: string;
    title: string;
    place: string;
    text?: string;
    employment?: "full_time" | "contract";
    /** Only jobs with one of our roles are listed. */
    role: string;
  },
) {
  const created = await context.request.post("/api/admin/jobs", {
    headers,
    data: {
      company_id: job.companyId,
      input: {
        title: job.title,
        description_html: `<p>${job.text ?? `${job.title} in ${job.place}, a role of its own.`}</p>`,
        location_raw: job.place,
        apply_url: `https://careers.example.test/jobs/${randomUUID()}`,
        source_published_at: new Date().toISOString(),
      },
      selections: {
        workplace_type: "onsite",
        remote_eligibility: "unknown",
        remote_eligible_countries: [],
        remote_eligible_regions: [],
        employment_type: job.employment ?? "full_time",
        seniority_level: "mid",
        normalized_role_id: job.role,
      },
      visibility_status: "draft",
    },
  });
  expect(created.status(), await created.text()).toBe(201);
  const body = await created.json();
  const published = await context.request.post(
    `/api/admin/jobs/${body.job.id}/actions`,
    {
      headers,
      data: {
        action: "publish",
        expected_version: body.job.version,
        reason: "Search test",
      },
    },
  );
  expect(published.status(), await published.text()).toBe(200);
  return String(body.job.id);
}

test("search: places, copies of one job, filter counts and nothing found", async ({
  browser,
  page,
}) => {
  const admin = await browser.newContext();
  await signInAdmin(admin);
  // Letters only, so the tag is one word in every search.
  const tag = randomUUID()
    .replace(/[^a-f]/g, "")
    .padEnd(8, "q")
    .slice(0, 8);
  const title = `Zumbrella Product Designer ${tag}`;
  const company = await addCompany(admin, `Search Co ${tag}`, `search-${tag}`);
  const other = await addCompany(admin, `Tennis ${tag}`, `my-alten${tag}`);
  await addJob(admin, {
    companyId: company.id,
    title,
    role: "product-designer",
    place: "Bengaluru, India",
  });
  await addJob(admin, {
    companyId: company.id,
    title,
    role: "product-designer",
    place: "Berlin, Germany",
    employment: "contract",
  });
  // One opening posted twice, with one word of the text changed.
  const text = Array.from({ length: 80 }, (_, i) => `detail${i}`).join(" ");
  const twice = `Zumbrella Software Engineer ${tag}`;
  const first = await addJob(admin, {
    companyId: company.id,
    title: twice,
    role: "software-engineer",
    place: "Berlin, Germany",
    text,
  });
  const copy = await addJob(admin, {
    companyId: company.id,
    title: twice,
    role: "software-engineer",
    place: "Berlin, Germany",
    text: text.replace("detail40", "edited"),
  });
  await admin.close();

  type Found = { total: number; items: Array<{ id: string; title: string }> };
  const search = async (q: string, extra = ""): Promise<Found> => {
    const response = await page.request.get(
      `/api/jobs?q=${encodeURIComponent(q)}${extra}`,
    );
    expect(response.status()).toBe(200);
    return response.json();
  };

  // 1. Listed once; the copy's own page still opens.
  await expect
    .poll(async () => (await search(twice)).total, { timeout: 20000 })
    .toBe(1);
  expect((await search(twice)).items[0].id).toBe(first);
  expect((await page.request.get(`/api/jobs/${copy}`)).status()).toBe(200);

  // 2. The place filters, in every spelling; an empty place finds nothing.
  expect((await search(title)).total).toBe(2);
  for (const place of ["bengaluru", "Bangalore", "in India"])
    expect((await search(`${title} ${place}`)).total, place).toBe(1);
  expect((await search(`${title} jaipur`)).total).toBe(0);

  // 5. Filter counts are for this search, and equal what the list shows.
  const facets = await (
    await page.request.get(`/api/jobs/filters?q=${encodeURIComponent(title)}`)
  ).json();
  const countOf = (list: Array<{ value: string; count: number }>, id: string) =>
    list.find((option) => option.value === id)?.count;
  expect(countOf(facets.employments, "full_time")).toBe(1);
  expect(countOf(facets.employments, "contract")).toBe(1);
  expect(countOf(facets.countries, "IN")).toBe(1);
  expect((await search(title, "&country=IN")).total).toBe(1);

  await page.goto(`/explore?q=${encodeURIComponent(title)}`);
  await expect(page.getByRole("heading", { name: title })).toHaveCount(2);
  await page.getByRole("button", { name: /^Filters/ }).click();
  await expect(
    page.getByRole("dialog").getByRole("checkbox", { name: /^Full[ -]time/i }),
  ).toContainText("1", { timeout: 20000 });

  const nothing = `${title} jaipur`;
  await page.goto(`/explore?q=${encodeURIComponent(nothing)}`);
  await expect(page.getByText(`No jobs match “${nothing}”`)).toBeVisible();

  // 12. A web address with the word in its middle is not a match.
  const companies = async (q: string) =>
    JSON.stringify(
      await (
        await page.request.get(`/api/companies?q=${encodeURIComponent(q)}`)
      ).json(),
    );
  expect(await companies(`alten${tag}`)).not.toContain(other.name);
  expect(await companies(other.name)).toContain(other.name);

  // 9. The tab names the company while its page is loading.
  await page.route("**/api/companies/**", () => {});
  await page.goto(`/companies/${company.slug}`);
  await expect(page).toHaveTitle(/^Search Co .+ jobs \| ApplyStraight$/i);
});

test("tab titles of the account screens", async ({ page }) => {
  for (const [path, title] of [
    ["/login", "Sign in"],
    ["/forgot-password", "Reset your password"],
  ]) {
    await page.goto(path);
    await expect(page, path).toHaveTitle(`${title} | ApplyStraight`);
  }
  // From the job list to another screen and back.
  await page.goto("/explore?discovered=any");
  await expect(page).toHaveTitle("Explore jobs | ApplyStraight");
  await page
    .getByRole("banner")
    .getByRole("link", { name: "Sign in", exact: true })
    .click();
  await expect(page).toHaveTitle("Sign in | ApplyStraight");
  await page.goBack();
  await expect(page).toHaveTitle("Explore jobs | ApplyStraight");
});

test("role pages have the job list's header, and its search box works", async ({
  page,
}) => {
  for (const path of ["/jobs", "/jobs/product-designer"]) {
    await page.goto(path);
    const header = page.getByRole("banner").first();
    await expect(header.getByRole("searchbox")).toBeVisible();
    await expect(header.getByRole("link", { name: "Sign in" })).toBeVisible();
    await expect(
      header.getByRole("link", { name: "Create account" }),
    ).toBeVisible();
    expect(await noHorizontalOverflow(page), path).toBe(true);
  }
  await page.getByRole("searchbox", { name: "Search jobs" }).fill("designer");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/explore\?q=designer/);
  // Guides keep the site's own header.
  await page.goto("/about");
  await expect(page.locator("header.nav")).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
});

test("popular searches are the same on the homepage, without the empty ones", async ({
  request,
}) => {
  const html = await (await request.get("/")).text();
  const list = /aria-label="Popular searches">([\s\S]*?)<\/nav>/.exec(html)![1];
  const links = [...list.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)];
  expect(links.map(([, href, label]) => [href, label])).toEqual(
    POPULAR_SEARCHES.map((link) => [...link]),
  );
  expect(list).not.toMatch(/designer\/(bengaluru|remote-india)/);
});
