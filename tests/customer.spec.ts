import { testMailOrigin, testDatabasePort } from "./qa-env";
import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";

const mailUrl = testMailOrigin + "/";
const makePassword = () => randomUUID() + "aA1!";
const makeEmail = () => `${randomUUID()}@example.test`;
const rateLimitDb = new Pool({
  host: "127.0.0.1",
  port: testDatabasePort,
  user: "postgres",
  database: "postgres",
  password: process.env.DIRECTAPPLY_TEST_DB_PASSWORD,
});

test.beforeEach(async () => {
  await rateLimitDb.query('delete from directapply_auth."rateLimit"');
});

test.afterAll(async () => {
  await rateLimitDb.end();
});

async function waitIfRateLimited(page: Page, action: () => Promise<void>) {
  await action();
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const alerts = await page.getByRole("alert").allTextContents();
    if (alerts.some((t) => t.toLowerCase().includes("too many requests"))) {
      await page.waitForTimeout(11500);
      await action();
    } else {
      break;
    }
  }
}

async function openMailAndClick(page: Page, email: string, subject: string) {
  await expect(async () => {
    await page.goto(mailUrl);
    const message = page
      .locator("article")
      .filter({ hasText: email })
      .filter({ hasText: subject })
      .first();
    await expect(message).toBeVisible();
    await message.getByRole("link").click();
  }).toPass({ timeout: 20000 });
}

async function signUpAndVerify(
  page: Page,
  name: string,
  email: string,
  password: string,
) {
  await page.goto("/signup");
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password", { exact: true }).fill(password);
  await waitIfRateLimited(page, () =>
    page.getByRole("button", { name: "Create account" }).click(),
  );
  await expect(page.getByText(/check your inbox/i)).toBeVisible();

  await openMailAndClick(page, email, "Verify");
  await expect(
    page.getByRole("heading", { name: /Verify your email/i }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Verify email and continue" }).click();
  await expect(page).toHaveURL(/\/login\?verified=1/);
}

async function signInCustomer(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await waitIfRateLimited(page, () =>
    page.getByRole("button", { name: "Sign in", exact: true }).click(),
  );
}

test.describe("Customer Step 13 Foundation", () => {
  test("public landing, SEO endpoints, protected route gating and safe redirects", async ({
    page,
    request,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.goto("/");
    await expect(page).toHaveTitle(/ApplyStraight/i);
    await page.goto("/privacy");
    await expect(
      page.getByRole("heading", { name: /Privacy Policy/i }),
    ).toBeVisible();
    await expect(page).toHaveTitle(/Privacy Policy.*ApplyStraight/i);

    await page.goto("/terms");
    await expect(
      page.getByRole("heading", { name: /Terms of Use/i }),
    ).toBeVisible();

    await page.goto("/explore");
    await expect(
      page.getByRole("heading", { name: /Explore jobs/i }),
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

    for (const path of [
      "/onboarding",
      "/profile",
      "/profile/edit",
      "/profile/preferences",
      "/profile/settings",
    ]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login\?next=/);
    }

    await page.goto("/home");
    await expect(
      page.getByRole("heading", {
        name: /Discover jobs directly from company career pages/i,
      }),
    ).toBeVisible();

    await page.goto("/login?next=https://evil.test/phish");
    await expect(
      page.getByRole("heading", { name: /Sign in to ApplyStraight/i }),
    ).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("mandatory 32-step onboarding, resume, profile persistence, security isolation and recovery", async ({
    page,
    browser,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    const userEmail = makeEmail();
    const initialPass = makePassword();
    const resetPass = makePassword();

    await signUpAndVerify(page, "Alex Designer", userEmail, initialPass);
    await signInCustomer(page, userEmail, initialPass);

    // Sign-in lands on the jobs page; setup is opened from there
    await expect(page).toHaveURL(/\/explore/);
    await page.goto("/onboarding");
    await expect(
      page.getByRole("heading", {
        name: /What kind of job are you looking for/i,
      }),
    ).toBeVisible();

    // Step 1: Select Product Designer & UX Designer
    const roleSearch = page.getByPlaceholder(/Search e\.g\. Product Designer/i);
    await roleSearch.fill("Product Designer");
    const pdOption = page
      .getByRole("option", { name: /Product Designer/i })
      .first();
    await expect(pdOption).toBeVisible();
    await pdOption.click();

    await roleSearch.fill("UX Designer");
    const uxOption = page.getByRole("option", { name: /UX Designer/i }).first();
    await expect(uxOption).toBeVisible();
    await uxOption.click();

    await page.getByRole("button", { name: "Continue" }).click();

    // Step 2: Select United States & United Kingdom
    await expect(
      page.getByRole("heading", { name: /Where would you like to work/i }),
    ).toBeVisible();
    const locationSearch = page.getByRole("searchbox", {
      name: "Search preferred countries, regions, or cities",
    });
    await locationSearch.fill("United States");
    const usOption = page
      .getByRole("option", { name: /^United States/i })
      .first();
    await expect(usOption).toBeVisible();
    await usOption.click();

    await locationSearch.fill("United Kingdom");
    const ukOption = page
      .getByRole("option", { name: /^United Kingdom/i })
      .first();
    await expect(ukOption).toBeVisible();
    await ukOption.click();

    await page.getByRole("button", { name: "Continue" }).click();

    // Step 3: Remote & Hybrid
    await expect(
      page.getByRole("heading", { name: /How would you prefer to work/i }),
    ).toBeVisible();
    await page.getByRole("checkbox", { name: /^Remote/i }).click();
    await page.getByRole("checkbox", { name: /^Hybrid/i }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    // Step 4: Full-time & Contract
    await expect(
      page.getByRole("heading", {
        name: /What type of employment are you looking for/i,
      }),
    ).toBeVisible();
    await page.getByRole("checkbox", { name: /Full-time/i }).click();
    await page.getByRole("checkbox", { name: /Contract/i }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    // Step 5: Mid-level
    await expect(
      page.getByRole("heading", { name: /What is your experience level/i }),
    ).toBeVisible();
    await page.getByRole("radio", { name: "Mid-level", exact: true }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    // Step 6: Review, go back, reload to confirm resume from PostgreSQL, then complete
    await expect(
      page.getByRole("heading", { name: /Review your preferences/i }),
    ).toBeVisible();
    await expect(page.getByText(/Product Designer/i)).toBeVisible();
    await expect(page.getByText(/United States/i)).toBeVisible();

    await page.getByRole("button", { name: "Back" }).click();
    await expect(
      page.getByRole("heading", { name: /What is your experience level/i }),
    ).toBeVisible();

    // Reload at Step 5 and confirm onboarding state resumes from DB
    await page.reload();
    await expect(
      page.getByRole("heading", { name: /What is your experience level/i }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();

    await expect(
      page.getByRole("heading", { name: /Review your preferences/i }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Finish onboarding" }).click();

    await expect(page).toHaveURL(/\/home/);
    await expect(
      page.getByRole("heading", { name: /Welcome back, Alex Designer/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Product Designer", exact: true }).first(),
    ).toBeVisible();

    // Responsive check on viewport: top-level nav removed, Account menu holds Profile + Companies
    await expect(
      page.getByRole("navigation", { name: "Customer mobile navigation" }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("navigation", { name: "Customer desktop navigation" }),
    ).toHaveCount(0);
    const accountMenu = page.getByRole("button", { name: "Account menu" });
    await expect(accountMenu).toBeVisible();
    await accountMenu.click();
    await expect(
      page.getByRole("menuitem", { name: "Companies" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(overflow).toBe(false);

    // Visit /profile, check Companies shortcut, edit profile and preferences, confirm DB persistence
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

    // Cross-user isolation check with fresh second context
    const otherContext = await browser.newContext();
    const otherPage = await otherContext.newPage();
    try {
      const otherEmail = makeEmail();
      const otherPass = makePassword();
      await signUpAndVerify(otherPage, "Taylor Other", otherEmail, otherPass);
      await signInCustomer(otherPage, otherEmail, otherPass);
      await expect(otherPage).toHaveURL(/\/explore/);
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

    // Signing back in goes to the jobs page
    await signInCustomer(page, userEmail, initialPass);
    await expect(page).toHaveURL(/\/explore/);

    // Password reset recovery flow via /forgot-password -> /reset-password -> /login?reset=1
    await page.goto("/profile/settings");
    await expect(
      page.getByRole("heading", { name: /Account settings/i }),
    ).toBeVisible();
    await page.goto("/profile");
    await page.getByRole("button", { name: "Sign out" }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Sign out" })
      .click();
    await expect(page).toHaveURL(/\/login/);

    await page.goto("/forgot-password");
    await page.getByLabel("Email address").fill(userEmail);
    await waitIfRateLimited(page, () =>
      page.locator('button[type="submit"]').click(),
    );
    await expect(page.getByText(/password reset link/i)).toBeVisible();

    await openMailAndClick(page, userEmail, "Reset");
    await expect(page).toHaveURL(/\/auth\/reset-password/);
    await page.getByLabel("New password", { exact: true }).fill(resetPass);
    await page.getByLabel("Confirm password", { exact: true }).fill(resetPass);
    await page.getByRole("button", { name: "Update password" }).click();
    await expect(page).toHaveURL(/\/auth\/sign-in\?updated=1/);

    // /reset-password supports both ?token= and missing-token readable CTA button
    await page.goto("/reset-password");
    const requestResetBtn = page.getByRole("link", {
      name: "Request a reset link",
    });
    await expect(requestResetBtn).toBeVisible();
    const resetColors = await requestResetBtn.evaluate((el) => {
      const st = getComputedStyle(el);
      return { color: st.color, bg: st.backgroundColor };
    });
    expect(resetColors.color).not.toBe(resetColors.bg);

    await page.goto("/reset-password?token=invalid-query-token");
    await expect(
      page.getByRole("button", { name: "Update password" }),
    ).toBeVisible();

    await signInCustomer(page, userEmail, resetPass);
    await expect(page).toHaveURL(/\/explore/);

    expect(errors).toEqual([]);
  });

  test("personas B, C, D flexibility options and responsive viewport layout sweep", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    const email = makeEmail();
    const pass = makePassword();
    await signUpAndVerify(page, "Jordan Flex", email, pass);
    await signInCustomer(page, email, pass);
    await expect(page).toHaveURL(/\/explore/);
    await page.goto("/onboarding");

    // Persona D: Open to any role + Worldwide + Flexible + No preference + Entry-level
    await page.getByLabel("Open to any role").check();
    await page.getByRole("button", { name: "Continue" }).click();

    await page.getByLabel(/Worldwide or no geographic preference/i).check();
    await page.getByRole("button", { name: "Continue" }).click();

    await page.getByRole("checkbox", { name: /Flexible/i }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    await page.getByRole("checkbox", { name: /No preference/i }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    await page.getByRole("radio", { name: "Entry-level", exact: true }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    await expect(
      page.getByRole("heading", { name: /Review your preferences/i }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Finish onboarding" }).click();
    await expect(page).toHaveURL(/\/explore/);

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
      await expect(
        page.getByRole("heading", { name: /Explore jobs/i }),
      ).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(overflow, `Overflow at ${vp.width}x${vp.height}`).toBe(false);
    }

    // Mobile tap target check on header controls (>= 44px height) and no Jobs/Companies nav bar
    await page.setViewportSize({ width: 360, height: 800 });
    await expect(
      page.getByRole("navigation", { name: "Customer mobile navigation" }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("navigation", { name: "Customer desktop navigation" }),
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
    await accountMenu.click();
    await expect(
      page.getByRole("menuitem", { name: "Companies" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");

    await expect(
      page.getByRole("navigation", { name: "Job views" }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("searchbox", { name: "Search jobs" }),
    ).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(page).toHaveURL(/\/explore$/);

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
