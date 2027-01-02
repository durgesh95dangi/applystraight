import { expect, test, type Page } from "@playwright/test";
import {
  clearLimits,
  completeOnboarding,
  makeEmail,
  noHorizontalOverflow,
  signInWithPassword,
  signUpWithCode,
  testDb,
} from "./code-auth";

// Customers sign up with an emailed 6-digit code, set a password during
// onboarding and sign in with email + password at /login. See
// tests/onboarding.spec.ts for the code screen, send limits and funnel
// events in detail.
const db = testDb();

test.beforeEach(async () => {
  await clearLimits(db);
});

test.afterAll(async () => {
  await db.end();
});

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
    expect(await sitemap.text()).toContain("<sitemapindex");
    expect(await robots.text()).toContain(
      "Sitemap: https://applystraight.com/sitemap.xml",
    );

    const unauthApi = await request.get("/api/customer/profile");
    expect(unauthApi.status()).toBe(401);

    // Onboarding questions come before sign-up, so a visitor may open them,
    // starting at the first one (the role).
    for (const path of ["/onboarding", "/onboarding/preferences"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/onboarding\/role$/);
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

    // Without a code waiting, /verify goes to the sign-in page, which can
    // send a new code and leads to sign-up.
    await page.goto("/verify");
    await expect(page).toHaveURL(/\/login$/);

    await page.goto("/login?next=https://evil.test/phish");
    await expect(
      page.getByRole("heading", { name: "Welcome back" }),
    ).toBeVisible();
    // Standard sign-in: email and password, no code option.
    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Send code" })).toHaveCount(
      0,
    );
    await expect(
      page.getByRole("link", { name: "Forgot password?" }),
    ).toBeVisible();
    expect(errors).toEqual([]);
    // A wrong password shows an error and stays on /login (the browser logs
    // the refused request, so errors are checked before this).
    await page.getByLabel("Email address").fill(makeEmail());
    await page.getByLabel("Password", { exact: true }).fill("not-the-password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
    // The old password page now lands on /login.
    await page.goto("/login/password?next=%2Fcompanies");
    await expect(page).toHaveURL(/\/login\?next=%2Fcompanies$/);
  });

  test("code sign-up, onboarding, profile persistence, security isolation and signing back in", async ({
    page,
    browser,
  }) => {
    const errors = collectErrors(page);
    const userEmail = makeEmail();

    await signUpWithCode(page, userEmail);
    const password = await completeOnboarding(page, {
      name: "Alex Designer",
      roleSearch: "Product Designer",
      workMode: "Remote",
    });
    await expect(
      page.getByRole("heading", { name: "Your jobs", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Job search results" }),
    ).toBeVisible();

    // Account menu holds Profile; no nav bar.
    await expect(
      page.getByRole("navigation", { name: "Customer mobile navigation" }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("navigation", { name: "Customer desktop navigation" }),
    ).toHaveCount(0);
    const accountMenu = page.getByRole("button", { name: "Account menu" });
    await expect(accountMenu).toBeVisible();
    await accountMenu.click();
    for (const item of ["Profile"])
      await expect(page.getByRole("menuitem", { name: item })).toBeVisible();
    await page.keyboard.press("Escape");
    expect(await noHorizontalOverflow(page)).toBe(true);

    // One profile page: the name saves from the page bar.
    // Onboarding no longer asks for a name; it is set here.
    await page.goto("/profile");
    await page.getByLabel("Display name").fill("Alex Morgan");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Changes saved")).toBeVisible();

    // Preferences show only the chosen options; each Edit opens a side panel.
    await expect(page.getByLabel("Search target job roles")).toHaveCount(0);
    await page.getByRole("button", { name: "Edit workplace" }).click();
    const panel = page.getByRole("dialog", { name: "Workplace" });
    await expect(panel.getByRole("checkbox", { name: /Hybrid/ })).toBeVisible();
    await panel.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("button", { name: "Edit roles" }).click();
    const rolesPanel = page.getByRole("dialog", { name: "Target roles" });
    await rolesPanel.getByLabel("Open to any role").click();
    await rolesPanel.getByRole("button", { name: "Save" }).click();
    await expect(rolesPanel).toHaveCount(0);
    await expect(page.getByText("Open to any role")).toBeVisible();

    // Old section links still land on the profile page.
    await page.goto("/profile/preferences");
    await expect(page).toHaveURL(/\/profile#preferences$/);
    await page.reload();
    await expect(
      page.getByRole("heading", { name: /Alex Morgan/i }),
    ).toBeVisible();
    // Experience level is no longer asked anywhere in the user app.
    await expect(page.getByText(/Experience level/i)).toHaveCount(0);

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
      await expect(otherPage).toHaveURL(/\/onboarding\/role$/);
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

    // Sign out from Profile -> Confirm dialog -> the home page (Dec 14
    // review: not the sign-in page).
    await page.goto("/profile");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Sign out" })
      .click();
    await expect(page).not.toHaveURL(/\/profile/);
    expect((await page.request.get("/api/customer/profile")).status()).toBe(
      401,
    );

    // Signing back in with the password goes straight to jobs, same account.
    await signInWithPassword(page, userEmail, password!);
    await expect(page).toHaveURL(/\/explore(\?role=|$)/);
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
    await expect(page).toHaveURL(/\/explore(\?role=|$)/);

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
      await expect(page).toHaveURL(/\/explore(\?role=|$)/);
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
    const homeLink = page
      .getByRole("banner")
      .getByRole("link", { name: "ApplyStraight home" });
    const accountMenu = page.getByRole("button", { name: "Account menu" });
    await expect(homeLink).toBeVisible();
    await expect(accountMenu).toBeVisible();
    expect((await homeLink.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(
      44,
    );
    expect(
      (await accountMenu.boundingBox())?.height ?? 0,
    ).toBeGreaterThanOrEqual(44);

    // Navigate via Account menu -> Profile
    await accountMenu.click();
    await page.getByRole("menuitem", { name: "Profile" }).click();
    await expect(page).toHaveURL(/\/profile$/);
    expect(errors).toEqual([]);
  });
});
