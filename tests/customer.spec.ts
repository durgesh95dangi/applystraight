import { expect, test, type Page } from "@playwright/test";
import {
  clearLimits,
  completeOnboarding,
  enterCode,
  inboxCodes,
  makeEmail,
  noHorizontalOverflow,
  signUpWithCode,
  skipResendWait,
  testDb,
  waitForCode,
} from "./code-auth";

// Customers sign up and sign in with an emailed 6-digit code; there are no
// customer passwords. See tests/onboarding.spec.ts for the code screen,
// send limits and funnel events in detail.
const db = testDb();

test.beforeEach(async () => {
  await clearLimits(db);
});

test.afterAll(async () => {
  await db.end();
});

/** Signs an existing customer back in with a fresh code. */
async function signInWithCode(page: Page, email: string) {
  await skipResendWait(db, email);
  const before = (await inboxCodes(page.request, email)).length;
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page).toHaveURL(/\/verify/);
  await enterCode(page, await waitForCode(page.request, email, before + 1));
  await expect(page).not.toHaveURL(/\/verify/, { timeout: 20000 });
}

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  return errors;
}

test.describe("Customer Step 13 Foundation", () => {
  test("public landing, SEO endpoints, protected route gating and safe redirects", async ({
    page,
    request,
  }) => {
    const errors = collectErrors(page);

    await page.goto("/");
    await expect(page).toHaveTitle(/ApplyStraight/i);
    await page.goto("/privacy");
    await expect(
      page.getByRole("heading", { name: /Privacy Policy/i }),
    ).toBeVisible();
    await expect(page).toHaveTitle(/Privacy Policy.*ApplyStraight/i);

    await page.goto("/terms");
    await expect(
      page.getByRole("heading", { name: /Terms of Service/i }),
    ).toBeVisible();

    await page.goto("/explore");
    await expect(
      page.getByRole("heading", { name: "Find a job", level: 1 }),
    ).toBeVisible();

    await page.goto("/companies");
    await expect(
      page.getByRole("heading", { name: /^Companies$/i }),
    ).toBeVisible();

    const robots = await request.get("/robots.txt");
    expect(robots.status()).toBe(200);
    expect(await robots.text()).toContain("Disallow: /admin");
    expect(await robots.text()).toContain("Disallow: /onboarding");

    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    expect(await sitemap.text()).toContain("<urlset");

    const unauthApi = await request.get("/api/customer/profile");
    expect(unauthApi.status()).toBe(401);

    // Onboarding questions come before sign-up, so a visitor may open them,
    // starting at the first one.
    for (const path of ["/onboarding", "/onboarding/role"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/onboarding\/name$/);
    }

    for (const path of [
      "/profile",
      "/profile/edit",
      "/profile/preferences",
      "/profile/settings",
    ]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login\?next=/);
    }

    // Without a code waiting, /verify goes back to sign-up, which asks the
    // onboarding questions first.
    await page.goto("/verify");
    await expect(page).toHaveURL(/\/onboarding\/name$/);

    await page.goto("/login?next=https://evil.test/phish");
    await expect(
      page.getByRole("heading", { name: "Welcome back" }),
    ).toBeVisible();
    // No password field anywhere in customer sign-in.
    await expect(page.locator('input[type="password"]')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("code sign-up, onboarding, profile persistence, security isolation and signing back in", async ({
    page,
    browser,
  }) => {
    const errors = collectErrors(page);
    const userEmail = makeEmail();

    await signUpWithCode(page, userEmail);
    await completeOnboarding(page, {
      name: "Alex Designer",
      roleSearch: "Product Designer",
      workMode: "Remote",
      level: "Mid",
    });
    await expect(
      page.getByRole("heading", { name: "Your jobs", level: 1 }),
    ).toBeVisible();
    await expect(
      page
        .getByText(/^Newest jobs for Product Designer\./)
        .or(page.getByText(/^No Product Designer jobs/)),
    ).toBeVisible();

    // Account menu holds Profile, Preferences and Settings; no nav bar.
    await expect(
      page.getByRole("navigation", { name: "Customer mobile navigation" }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("navigation", { name: "Customer desktop navigation" }),
    ).toHaveCount(0);
    const accountMenu = page.getByRole("button", { name: "Account menu" });
    await expect(accountMenu).toBeVisible();
    await accountMenu.click();
    for (const item of ["Profile", "Preferences", "Settings"])
      await expect(page.getByRole("menuitem", { name: item })).toBeVisible();
    await page.keyboard.press("Escape");
    expect(await noHorizontalOverflow(page)).toBe(true);

    // Profile shows the onboarding answers; edits persist.
    await page.goto("/profile");
    await expect(
      page.getByRole("heading", { name: /Alex Designer/i }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Companies" })).toBeVisible();

    await page.goto("/profile/edit");
    await page.getByLabel("Display name").fill("Alex Morgan");
    await page.getByLabel(/Current job title/i).fill("Lead Product Designer");
    await page.getByRole("combobox", { name: /Current country/i }).click();
    await page
      .getByRole("option", { name: "United States of America" })
      .click();
    await page.getByLabel(/Current city/i).fill("New York");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText(/Profile updated/i)).toBeVisible();

    await page.goto("/profile/preferences");
    await page.getByRole("combobox", { name: /Experience level/i }).click();
    await page.getByRole("option", { name: "Senior", exact: true }).click();
    await page.getByRole("button", { name: "Save preferences" }).click();
    await expect(page.getByText(/Preferences updated/i)).toBeVisible();

    await page.goto("/profile");
    await page.reload();
    await expect(
      page.getByRole("heading", { name: /Alex Morgan/i }),
    ).toBeVisible();
    await expect(page.getByText("Lead Product Designer")).toBeVisible();
    await expect(page.getByText("Senior", { exact: true })).toBeVisible();

    // Customer cannot access admin endpoints or dashboard
    const adminApi = await page.request.get("/api/admin/session");
    expect(adminApi.status()).toBe(403);
    const adminPage = await page.request.get("/admin/dashboard", {
      maxRedirects: 0,
    });
    expect([401, 403, 302]).toContain(adminPage.status());

    // A second new user sees only their own, empty profile.
    const otherContext = await browser.newContext();
    const otherPage = await otherContext.newPage();
    try {
      const otherEmail = makeEmail();
      await signUpWithCode(otherPage, otherEmail);
      await expect(otherPage).toHaveURL(/\/onboarding\/name$/);
      const otherProfileRes = await otherPage.request.get(
        "/api/customer/profile",
      );
      expect(otherProfileRes.status()).toBe(200);
      const otherProfile = await otherProfileRes.json();
      expect(otherProfile.profile.email).toBe(otherEmail);
      expect(otherProfile.profile.display_name).toBeNull();
      expect(otherProfile.preferences.roles).toEqual([]);
    } finally {
      await otherContext.close();
    }

    // Sign out from Profile -> Confirm dialog -> redirect to /login
    await page.goto("/profile");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Sign out" })
      .click();
    await expect(page).toHaveURL(/\/login/);
    expect((await page.request.get("/api/customer/profile")).status()).toBe(
      401,
    );

    // Signing back in with a new code goes straight to jobs, same account.
    await signInWithCode(page, userEmail);
    await expect(page).toHaveURL(/\/explore$/);
    await page.goto("/profile");
    await expect(
      page.getByRole("heading", { name: /Alex Morgan/i }),
    ).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("skipped preferences and responsive viewport layout sweep", async ({
    page,
  }) => {
    const errors = collectErrors(page);
    const email = makeEmail();
    await signUpWithCode(page, email);
    await completeOnboarding(page, {
      name: "Jordan Flex",
      roleSearch: "Software Engineer",
      skipPreferences: true,
    });
    await expect(page).toHaveURL(/\/explore$/);

    // Responsive check across 320px, 360px, 768px, 1024px, 1440px, 1920px
    for (const vp of [
      { width: 320, height: 740 },
      { width: 360, height: 800 },
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1440, height: 900 },
      { width: 1920, height: 1080 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto("/home");
      await expect(page).toHaveURL(/\/explore$/);
      await expect(
        page.getByRole("heading", { name: "Your jobs", level: 1 }),
      ).toBeVisible();
      expect(
        await noHorizontalOverflow(page),
        `Overflow at ${vp.width}x${vp.height}`,
      ).toBe(true);
    }

    // Mobile tap targets on header controls (>= 44px) and no nav bar
    await page.setViewportSize({ width: 360, height: 800 });
    await expect(
      page.getByRole("navigation", { name: "Customer mobile navigation" }),
    ).toHaveCount(0);
    const homeLink = page.getByRole("link", { name: "ApplyStraight home" });
    const accountMenu = page.getByRole("button", { name: "Account menu" });
    await expect(homeLink).toBeVisible();
    await expect(accountMenu).toBeVisible();
    expect((await homeLink.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(
      44,
    );
    expect(
      (await accountMenu.boundingBox())?.height ?? 0,
    ).toBeGreaterThanOrEqual(44);

    // Navigate via Account menu -> Profile -> Companies
    await accountMenu.click();
    await page.getByRole("menuitem", { name: "Profile" }).click();
    await expect(page).toHaveURL(/\/profile$/);
    const profileCompanies = page.getByRole("link", { name: "Companies" });
    await expect(profileCompanies).toBeVisible();
    await profileCompanies.click();
    await expect(page).toHaveURL(/\/companies$/);
    expect(errors).toEqual([]);
  });
});
