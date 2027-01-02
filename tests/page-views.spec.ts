import { expect, test, type Page } from "@playwright/test";
import { gunzipSync } from "node:zlib";

/**
 * Page views without cookies or a question (src/lib/analytics.ts). The events
 * are read where the browser sends them; the test server drops them too, so
 * nothing leaves the machine.
 */
type Sent = { event: string; properties: Record<string, unknown> };

async function watch(page: Page) {
  const sent: Sent[] = [];
  const elsewhere: string[] = [];
  // PostHog ignores browsers that say they are automated.
  await page.addInitScript(() => {
    for (const [name, value] of [
      ["webdriver", false],
      ["userAgentData", undefined],
    ] as const)
      Object.defineProperty(Navigator.prototype, name, { get: () => value });
  });
  await page.context().route("**/api/s/**", (route) => {
    const body = route.request().postDataBuffer()!;
    const text = (body[0] === 31 ? gunzipSync(body) : body).toString();
    const data = JSON.parse(
      text.startsWith("data=")
        ? Buffer.from(decodeURIComponent(text.slice(5)), "base64").toString()
        : text,
    );
    sent.push(...(Array.isArray(data) ? data : (data.batch ?? [data])));
    return route.fulfill({ json: { status: 1 } });
  });
  page.on("request", (request) => {
    if (/google-analytics|googletagmanager|posthog\.com/.test(request.url()))
      elsewhere.push(request.url());
  });
  const views = () => sent.filter((item) => item.event === "$pageview");
  return { sent, views, elsewhere };
}

const savedByTracking = (page: Page) =>
  page.evaluate(() =>
    [
      ...document.cookie.split("; "),
      ...Object.keys(localStorage),
      ...Object.keys(sessionStorage),
    ].filter((name) => /^(ph_|__ph|_ga|as-consent|dmn_chk)|posthog/.test(name)),
  );

for (const path of ["/", "/jobs", "/about", "/pricing", "/explore"])
  test(`A visit to ${path} is counted once, with where it came from, and asks nothing`, async ({
    page,
  }) => {
    const { sent, views, elsewhere } = await watch(page);
    await page.goto(
      `${path}?utm_source=news&utm_medium=email&utm_campaign=launch`,
      { referer: "https://www.example.com/list" },
    );
    await expect.poll(() => views().length).toBe(1);
    await page.waitForLoadState("networkidle");
    expect(views()).toHaveLength(1);
    expect(views()[0].properties).toMatchObject({
      $pathname: path,
      $referrer: "https://www.example.com/list",
      $referring_domain: "www.example.com",
      utm_source: "news",
      utm_medium: "email",
      utm_campaign: "launch",
      app_env: "local",
      $cookieless_mode: true,
    });
    expect(sent.map((item) => item.event)).not.toContain("$snapshot");
    await expect(page.getByRole("region", { name: "Cookies" })).toHaveCount(0);
    expect(await page.context().cookies()).toEqual([]);
    expect(await savedByTracking(page)).toEqual([]);
    expect(elsewhere).toEqual([]);
  });

test("Someone who leaves at once is counted", async ({ page }) => {
  const { views } = await watch(page);
  await page.goto("/", { waitUntil: "load" });
  await page.goto("about:blank");
  await expect.poll(() => views().length).toBe(1);
});

test("Page changes inside the app count, admin pages don't", async ({
  page,
}) => {
  const { sent, views } = await watch(page);
  await page.goto("/pricing");
  await expect.poll(() => views().length).toBe(1);
  await page.evaluate(() => {
    history.pushState({}, "", "/terms?token=secret-code&x=1");
  });
  await expect.poll(() => views().length).toBe(2);
  expect(views()[1].properties.$pathname).toBe("/terms");
  expect(JSON.stringify(sent)).not.toContain("secret-code");
  expect(JSON.stringify(sent)).toContain("token=hidden");

  const before = sent.length;
  await page.evaluate(() => history.pushState({}, "", "/admin/jobs"));
  await page.goto("/admin/login");
  await expect(page.locator("input[type=password]")).toBeVisible();
  // A page view goes out at once; this page never becomes network idle.
  await page.waitForTimeout(1500);
  expect(
    sent.slice(before).filter((item) => item.event === "$pageview"),
  ).toEqual([]);
});

test("A browser where staff signed in is not counted", async ({ page }) => {
  const { sent } = await watch(page);
  await page.addInitScript(() => localStorage.setItem("as-google-off", "1"));
  await page.goto("/pricing");
  await page.waitForLoadState("networkidle");
  expect(sent).toEqual([]);
});

test("What earlier tracking saved is deleted; the rest stays", async ({
  page,
}) => {
  await page.goto("/privacy");
  await page.evaluate(() => {
    for (const name of ["_ga", "_ga_FRMW4Q0909", "ph_test_posthog", "keep"])
      document.cookie = `${name}=1; path=/`;
    for (const key of ["as-consent", "ph_test_posthog", "keep"])
      localStorage.setItem(key, "yes");
    sessionStorage.setItem("ph_test_window_id", "1");
  });
  await page.goto("/");
  await expect.poll(() => savedByTracking(page)).toEqual([]);
  expect(
    await page.evaluate(() => [document.cookie, localStorage.getItem("keep")]),
  ).toEqual(["keep=1", "yes"]);
});

test("The privacy page says it and has no cookie choice", async ({ page }) => {
  await page.goto("/privacy");
  await expect(
    page.getByText("We count visits without cookies."),
  ).toBeVisible();
  await expect(page.getByText(/no screen recordings/)).toBeVisible();
  await expect(page.getByText(/Google Analytics/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /cookie/i })).toHaveCount(0);
});
