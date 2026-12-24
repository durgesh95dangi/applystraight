import { testOrigin, testDatabasePort } from "./qa-env";
import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { adminPages } from "../src/admin/navigation";

const origin = testOrigin;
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
test.afterEach(async () => {
  await db.query('delete from directapply_auth."rateLimit"');
});
test.afterAll(async () => {
  await db.end();
});

async function account(
  context: BrowserContext,
  role: "admin" | "user" = "admin",
  name = "Foundation Administrator",
) {
  const email = `${randomUUID()}@example.test`,
    password = randomUUID() + "Aa1!";
  const signup = await context.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: { name, email, password },
  });
  expect(signup.status()).toBe(200);
  const { user } = await signup.json();
  // Synthetic identities only, in the disposable test cluster. Real verification
  // links are covered independently by the existing account regression suite.
  await db.query(
    'update directapply_auth."user" set "emailVerified"=true,role=$1 where id=$2',
    [role, user.id],
  );
  const login = await context.request.post("/api/auth/sign-in/email", {
    headers: { origin },
    data: { email, password },
  });
  expect(login.status()).toBe(200);
  return { id: user.id as string, email, password, name };
}

async function navigate(page: Page, title: string) {
  const mobile = page.viewportSize()!.width < 768;
  if (mobile)
    await page
      .getByRole("button", { name: "Open navigation", exact: true })
      .click();
  const navigation = page.getByRole("navigation", {
    name: mobile ? "Mobile admin navigation" : "Admin navigation",
    exact: true,
  });
  await navigation.getByRole("link", { name: title, exact: true }).click();
  await expect(
    page.getByRole("heading", { name: title, exact: true, level: 1 }),
  ).toBeVisible();
  if (mobile) await expect(page.getByRole("dialog")).toHaveCount(0);
}

test("all workspaces share navigation, active states, real account details and working shortcuts", async ({
  context,
  page,
}, testInfo) => {
  const user = await account(context);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning")
      errors.push(message.text());
  });
  await page.goto("/admin/dashboard");
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true, level: 1 }),
  ).toBeVisible();
  await page
    .locator(".adm-header")
    .evaluate((element) =>
      element.setAttribute("data-test-persistent", "retained"),
    );
  const timings: { page: string; milliseconds: number }[] = [];
  for (const item of adminPages) {
    const started = Date.now();
    await navigate(page, item.title);
    timings.push({ page: item.title, milliseconds: Date.now() - started });
    await expect(page).toHaveTitle(`${item.title} | ApplyStraight Admin`);
    await expect(page.locator(".adm-header")).toHaveAttribute(
      "data-test-persistent",
      "retained",
    );
    await expect(
      page.locator('.adm-sidebar a[aria-current="page"]'),
    ).toHaveAttribute("href", item.path);
    if (
      !item.path.startsWith("/admin/intelligence") &&
      ![
        "Dashboard",
        "Companies",
        "Fetch Methods",
        "Normalization",
        "Jobs",
        "Synchronization",
        "Users",
        "Audit Logs",
        "Settings",
        "Monitoring",
      ].includes(item.title)
    )
      await expect(
        page.getByText("Planned module", { exact: true }),
      ).toBeVisible();
    expect((await context.request.get(item.path)).status()).toBe(200);
  }
  await page
    .getByRole("button", { name: "Open account menu", exact: true })
    .click();
  const menu = page.getByRole("menu");
  await expect(menu.getByText(user.email, { exact: true })).toBeVisible();
  await expect(menu.getByText(user.name, { exact: true })).toBeVisible();
  await expect(menu.getByText("admin", { exact: true })).toBeVisible();
  await menu.getByRole("menuitem", { name: "Account settings" }).click();
  await expect(page).toHaveURL(/\/admin\/settings#account$/);
  await expect(page.locator("#account")).toBeInViewport();
  await expect(
    page.locator("#account").getByText(user.email, { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Change password", exact: true }),
  ).toHaveAttribute("href", "/account/change-password");

  await navigate(page, "Dashboard");
  for (const label of ["Stored jobs", "Published", "Needs review", "Companies"])
    await expect(
      page.locator(".adm-stat h2").filter({ hasText: label }),
    ).toBeVisible();
  const companyCounts = await (
    await context.request.get("/api/admin/dashboard")
  ).json();
  await expect(page.locator(".adm-stat-value")).toHaveText(
    [
      companyCounts.jobs.discovered_24h,
      companyCounts.jobs.total,
      companyCounts.jobs.published,
      companyCounts.jobs.needs_review,
      companyCounts.summary.total,
    ].map((value: number) => value.toLocaleString()),
  );
  await expect(
    page.getByText(
      companyCounts.synchronization.automatic_boards
        ? "Company schedules enabled"
        : "No company schedules enabled",
      { exact: true },
    ),
  ).toHaveCount(1);
  if (!companyCounts.recent.length)
    await expect(
      page.getByText("Your activity feed starts here").first(),
    ).toBeVisible();
  const shortcuts = [
    ["Manage companies", "Companies"],
    ["Manage jobs", "Jobs"],
    ["Open fetch methods", "Fetch Methods"],
    ["View synchronization", "Synchronization"],
  ];
  for (const [label, title] of shortcuts) {
    await page.getByRole("link", { name: label, exact: true }).click();
    await expect(
      page.getByRole("heading", { name: title, exact: true, level: 1 }),
    ).toBeVisible();
    await page.goBack();
    await expect(
      page.getByRole("heading", { name: "Dashboard", exact: true, level: 1 }),
    ).toBeVisible();
    await page.goForward();
    await expect(
      page.getByRole("heading", { name: title, exact: true, level: 1 }),
    ).toBeVisible();
    await page.goBack();
    await expect(
      page.getByRole("heading", { name: "Dashboard", exact: true, level: 1 }),
    ).toBeVisible();
  }
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true, level: 1 }),
  ).toBeVisible();
  expect(errors).toEqual([]);
  await testInfo.attach("navigation-timings.json", {
    body: JSON.stringify(timings, null, 2),
    contentType: "application/json",
  });
});

test("sidebar preference, tooltips, mobile drawer and account menu support keyboard use", async ({
  context,
  page,
}) => {
  await account(context);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/admin/dashboard");
  await page
    .getByRole("button", { name: "Collapse sidebar", exact: true })
    .click();
  await expect(page.locator(".adm-sidebar")).toHaveCSS("width", "72px");
  const companies = page
    .getByRole("navigation", { name: "Admin navigation", exact: true })
    .getByRole("link", { name: "Companies", exact: true });
  await page
    .getByRole("navigation", { name: "Admin navigation", exact: true })
    .getByRole("link", { name: "Dashboard", exact: true })
    .focus();
  // Insights sits between Dashboard and Companies.
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(companies).toBeFocused();
  await expect(
    page.locator('[data-slot="tooltip-content"]:visible'),
  ).toHaveText("Companies");
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(page.locator(".adm-sidebar")).toHaveCSS("width", "72px");
  await page
    .getByRole("button", { name: "Expand sidebar", exact: true })
    .click();
  await expect(page.locator(".adm-sidebar")).toHaveCSS("width", "248px");

  const trigger = page.getByRole("button", {
    name: "Open account menu",
    exact: true,
  });
  await trigger.focus();
  await page.keyboard.press("ArrowDown");
  await expect(
    page.getByRole("menuitem", { name: "Account settings" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  expect(
    await trigger.evaluate((element) => getComputedStyle(element).outlineStyle),
  ).not.toBe("none");
});

test("dashboard and navigation fit all six required viewport widths", async ({
  context,
  page,
}, testInfo) => {
  await account(context);
  const widths =
    testInfo.project.name === "desktop" ? [1920, 1440, 1280] : [768, 390, 320];
  await page.goto("/admin/dashboard");
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true, level: 1 }),
  ).toBeVisible();
  for (const width of widths) {
    await page.setViewportSize({ width, height: 960 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    if (width < 768) {
      await expect(
        page.getByRole("button", { name: "Open navigation", exact: true }),
      ).toBeVisible();
      await expect(page.locator(".adm-sidebar")).toBeHidden();
    } else {
      await expect(page.locator(".adm-sidebar")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Collapse sidebar", exact: true }),
      ).toBeVisible();
    }
    const cards = await page.locator(".adm-stat").evaluateAll((elements) =>
      elements.map((element) => {
        const box = element.getBoundingClientRect();
        return { x: box.x, y: box.y, width: box.width, right: box.right };
      }),
    );
    expect(cards.every((card) => card.x >= 0 && card.right <= width)).toBe(
      true,
    );
    if (width < 768)
      expect(new Set(cards.map((card) => Math.round(card.x))).size).toBe(2);
    await page
      .getByRole("button", { name: "Open account menu", exact: true })
      .click();
    const box = await page.getByRole("menu").boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    await page.keyboard.press("Escape");
    await page.screenshot({
      path: testInfo.outputPath(`dashboard-${width}.png`),
      fullPage: false,
      animations: "disabled",
    });
  }
});

test("session loading hides protected content and failures recover without leaking server errors", async ({
  context,
  page,
}) => {
  const user = await account(context);
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/admin/session", async (route) => {
    await waiting;
    await route.continue().catch(() => {});
  });
  await page.goto("/admin/dashboard");
  await expect(
    page.getByRole("status", { name: "Verifying administrator access" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true, level: 1 }),
  ).toHaveCount(0);
  await expect(page.getByText(user.name, { exact: true })).toHaveCount(0);
  release();
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true, level: 1 }),
  ).toBeVisible();
  await page.unroute("**/api/admin/session");
  let failed = true;
  await page.route("**/api/admin/session", async (route) => {
    if (failed)
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: "PRIVATE_INTERNAL_DATABASE_SECRET" }),
      });
    else await route.continue();
  });
  await page.reload();
  await expect(page.getByRole("alert")).toContainText(
    "couldn’t verify administrator access",
  );
  await expect(page.locator("body")).not.toContainText(
    "PRIVATE_INTERNAL_DATABASE_SECRET",
  );
  await expect(page.getByText(user.name, { exact: true })).toHaveCount(0);
  failed = false;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true, level: 1 }),
  ).toBeVisible();
});

test("focus revalidation is coalesced and preserves the current reading position", async ({
  context,
  page,
}) => {
  await account(context);
  await page.setViewportSize({ width: 1440, height: 700 });
  await page.goto("/admin/dashboard");
  await expect(
    page.locator(".adm-dashboard-metrics .adm-stat-value"),
  ).toHaveCount(5);
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true, level: 1 }),
  ).toBeVisible();
  let requests = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/admin/session") requests++;
  });
  const revalidated = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/admin/session",
  );
  const readingPosition = await page.evaluate(() => {
    window.scrollTo(0, 400);
    window.dispatchEvent(new Event("focus"));
    document.dispatchEvent(new Event("visibilitychange"));
    return window.scrollY;
  });
  await revalidated;
  await expect(
    page.getByRole("status", { name: "Verifying administrator access" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true, level: 1 }),
  ).toBeVisible();
  await expect.poll(() => requests).toBe(1);
  expect(readingPosition).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.scrollY)).toBeCloseTo(
    readingPosition,
    0,
  );
});

test("every module denies anonymous and customer requests and revocation cannot flash new content", async ({
  browser,
  context,
  page,
}) => {
  const anonymous = await browser.newContext({ baseURL: origin });
  const customer = await browser.newContext({ baseURL: origin });
  try {
    await account(customer, "user");
    for (const item of adminPages) {
      const unauthenticated = await anonymous.request.get(item.path, {
        maxRedirects: 0,
      });
      expect(unauthenticated.status()).toBe(302);
      expect(unauthenticated.headers().location).toBe(origin + "/admin/login");
      const denied = await customer.request.get(item.path);
      expect(denied.status()).toBe(403);
      expect(await denied.text()).not.toContain("adm-shell");
    }
    const user = await account(context);
    await page.goto("/admin/dashboard");
    await expect(
      page.getByRole("heading", { name: "Dashboard", exact: true, level: 1 }),
    ).toBeVisible();
    await db.query(
      "update directapply_auth.\"user\" set role='user' where id=$1",
      [user.id],
    );
    if (page.viewportSize()!.width < 768)
      await page
        .getByRole("button", { name: "Open navigation", exact: true })
        .click();
    await page
      .getByRole("navigation", {
        name:
          page.viewportSize()!.width < 768
            ? "Mobile admin navigation"
            : "Admin navigation",
        exact: true,
      })
      .getByRole("link", { name: "Companies", exact: true })
      .click();
    await expect(page).toHaveURL(/\/admin\/login$/);
    await expect(page.locator(".adm-shell")).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Companies", exact: true, level: 1 }),
    ).toHaveCount(0);
    await page.goto("/");
    await expect(page.locator(".adm-shell")).toHaveCount(0);
  } finally {
    await anonymous.close();
    await customer.close();
  }
});

test("untrusted identity text is escaped and manipulated redirects or cookies cannot bypass guards", async ({
  context,
  page,
  browser,
}) => {
  const name = '<img src=x onerror="window.__qa_xss=true">';
  const user = await account(context, "admin", name);
  await page.goto("/admin/dashboard");
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true, level: 1 }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Open account menu", exact: true })
    .click();
  await expect(
    page.getByRole("menu").getByText(name, { exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => Object.hasOwn(window, "__qa_xss"))).toBe(
    false,
  );
  await expect(page.getByRole("menu").locator("img")).toHaveCount(0);
  const redirect = await context.request.post("/api/auth/sign-in/email", {
    headers: { origin },
    data: {
      email: user.email,
      password: user.password,
      callbackURL: "https://attacker.example/steal",
    },
  });
  expect(redirect.status()).toBe(403);
  expect(redirect.headers().location).toBeUndefined();
  const state = await context.storageState();
  state.cookies = state.cookies.map((cookie) =>
    cookie.name.includes("session_token")
      ? { ...cookie, value: cookie.value + "tampered" }
      : cookie,
  );
  const tampered = await browser.newContext({
    baseURL: origin,
    storageState: state,
  });
  try {
    expect((await tampered.request.get("/api/admin/session")).status()).toBe(
      401,
    );
  } finally {
    await tampered.close();
  }
  const injected = await context.request.get(
    "/api/admin/session?id=" + encodeURIComponent("' OR 1=1 --"),
  );
  expect(injected.status()).toBe(200);
  expect((await injected.json()).user.id).toBe(user.id);
});

test("admin text contrast and named controls remain accessible in light and dark styling", async ({
  context,
  page,
}) => {
  await account(context);
  await page.goto("/admin/dashboard");
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true, level: 1 }),
  ).toBeVisible();
  expect(await page.locator("html").getAttribute("lang")).toBe("en");
  for (const dark of [false, true]) {
    await page.evaluate(
      (enabled) => document.documentElement.classList.toggle("dark", enabled),
      dark,
    );
    // Linked cards fade to their new colour; measure once that is done.
    await page.evaluate(() =>
      Promise.all(document.getAnimations().map((a) => a.finished)),
    );
    const contrasts = await page.evaluate(() => {
      const luminance = (values: number[]) =>
        values
          .slice(0, 3)
          .map((value) => value / 255)
          .map((value) =>
            value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
          )
          .reduce(
            (sum, value, index) =>
              sum + value * [0.2126, 0.7152, 0.0722][index],
            0,
          );
      const parse = (value: string) =>
        (value.match(/[\d.]+/g) ?? []).map(Number);
      return [
        ".adm-page-header h1",
        ".adm-overview-strip",
        ".adm-stat h2",
        ".adm-attention-list small",
        ".adm-badge",
        ".adm-inline-facts dt",
      ].map((selector) => {
        const element = document.querySelector<HTMLElement>(selector)!;
        const foreground = luminance(parse(getComputedStyle(element).color));
        let parent: HTMLElement | null = element;
        let background = "rgb(255, 255, 255)";
        while (parent) {
          const color = getComputedStyle(parent).backgroundColor;
          const values = parse(color);
          if (
            color !== "transparent" &&
            (values.length === 3 || values[3] !== 0)
          ) {
            background = color;
            break;
          }
          parent = parent.parentElement;
        }
        const back = luminance(parse(background));
        return {
          selector,
          ratio:
            (Math.max(foreground, back) + 0.05) /
            (Math.min(foreground, back) + 0.05),
        };
      });
    });
    for (const result of contrasts)
      expect(
        result.ratio,
        `${dark ? "dark" : "light"} ${result.selector}`,
      ).toBeGreaterThanOrEqual(4.5);
  }
  const names = await page
    .getByRole("button")
    .evaluateAll((elements) =>
      elements.map(
        (element) =>
          element.getAttribute("aria-label") || element.textContent?.trim(),
      ),
    );
  expect(names.every(Boolean)).toBe(true);
});
