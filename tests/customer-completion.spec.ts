import { testOrigin, testDatabasePort } from "./qa-env";
import { FREE_TRIAL_ON } from "../src/shared/paywall";
import { expect, test, type BrowserContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { chooseWorkStyle, setFoundDaysAgo } from "./code-auth";

const origin = testOrigin;
const dbConfig = {
  host: "127.0.0.1",
  port: testDatabasePort,
  user: "postgres",
  database: "postgres",
  password: process.env.DIRECTAPPLY_TEST_DB_PASSWORD,
};
const db = new Pool(dbConfig);
const applyButton = FREE_TRIAL_ON ? "Sign up to apply" : "Apply with Premium";

test.use({ actionTimeout: 15000 });

test.beforeEach(async () => {
  test.setTimeout(120000);
  await db.query('delete from directapply_auth."rateLimit"');
});

test.afterAll(async () => {
  await db.end();
});

async function createAccountAndSignIn(
  context: BrowserContext,
  role: "admin" | "user",
  displayName: string,
) {
  const email = `e2e15-${randomUUID()}@example.test`;
  const password = `${randomUUID()}Aa1!`;
  const signup = await context.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: { name: displayName, email, password },
  });
  expect(signup.status()).toBe(200);
  const { user } = await signup.json();
  await db.query(
    'update directapply_auth."user" set role=$1,"emailVerified"=true where id=$2',
    [role, user.id],
  );
  const signin = await context.request.post("/api/auth/sign-in/email", {
    headers: { origin },
    data: { email, password },
  });
  expect(signin.status()).toBe(200);
  return { userId: String(user.id), email, password };
}

async function createVerifiedUnonboardedAccount(
  context: BrowserContext,
  displayName: string,
) {
  const email = `e2e15-cust-${randomUUID()}@example.test`;
  const password = `${randomUUID()}Aa1!`;
  const signup = await context.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: { name: displayName, email, password },
  });
  expect(signup.status()).toBe(200);
  const { user } = await signup.json();
  await db.query(
    'update directapply_auth."user" set role=\'user\',"emailVerified"=true where id=$1',
    [user.id],
  );
  return { userId: String(user.id), email, password };
}

async function adminCreateCompany(
  context: BrowserContext,
  name: string,
  opts?: {
    industry?: string;
    status?: "active" | "inactive";
    country?: string;
    size?: string;
  },
) {
  const unique = randomUUID().slice(0, 8);
  const res = await context.request.post("/api/admin/companies", {
    headers: { origin },
    data: {
      name: `${name} ${unique}`,
      website_url: `https://co-${unique}.example.test`,
      careers_url: `https://co-${unique}.example.test/careers`,
      industry: opts?.industry ?? "Cloud Software",
      company_size: opts?.size ?? "501-1000",
      headquarters_city: "San Francisco",
      headquarters_country: opts?.country ?? "United States",
      description: `${name} official company profile for E2E verification.`,
      internal_notes: "ADMIN_ONLY_COMP_SECRET",
      status: opts?.status ?? "active",
    },
  });
  expect(res.status(), await res.text()).toBe(201);
  return await res.json();
}

async function adminCreateJob(
  context: BrowserContext,
  params: {
    companyId: string;
    title: string;
    locationRaw?: string;
    workplaceType?: "remote" | "hybrid" | "onsite";
    remoteEligibility?:
      "worldwide" | "country_restricted" | "region_restricted" | "unknown";
    remoteCountries?: string[];
    normalizedRoleId?: string;
    jobCategoryId?: string;
    salaryText?: string;
    publish?: boolean;
  },
) {
  const createRes = await context.request.post("/api/admin/jobs", {
    headers: { origin },
    data: {
      company_id: params.companyId,
      input: {
        title: params.title,
        description_html:
          `<h2>About the role</h2><p>${params.title} collaborates closely across product teams.<script>window.__xss=true</script></p>` +
          `<h3>Responsibilities</h3><ul><li>Lead end-to-end delivery</li><li>Partner with engineering</li></ul>` +
          `<h3>Requirements</h3><ul><li>Demonstrated portfolio experience</li></ul>`,
        location_raw: params.locationRaw ?? "San Francisco, United States",
        apply_url: `https://careers.example.test/jobs/${randomUUID()}`,
        source_published_at: new Date().toISOString(),
        salary_raw: params.salaryText ?? "USD 150,000 - 190,000 per year",
      },
      selections: {
        workplace_type: params.workplaceType ?? "hybrid",
        remote_eligibility: params.remoteEligibility ?? "unknown",
        remote_eligible_countries: params.remoteCountries ?? [],
        employment_type: "full_time",
        seniority_level: "senior",
        ...(params.normalizedRoleId
          ? { normalized_role_id: params.normalizedRoleId }
          : {}),
        ...(params.jobCategoryId
          ? { job_category_id: params.jobCategoryId }
          : {}),
      },
      visibility_status: "draft",
      internal_notes: "SECRET_JOB_NOTE_DO_NOT_LEAK",
    },
  });
  expect(createRes.status(), await createRes.text()).toBe(201);
  const created = await createRes.json();
  if (params.publish !== false) {
    const pubRes = await context.request.post(
      `/api/admin/jobs/${created.job.id}/actions`,
      {
        headers: { origin },
        data: {
          action: "publish",
          expected_version: created.job.version,
          reason: "Step 15 E2E publish",
        },
      },
    );
    expect(pubRes.status(), await pubRes.text()).toBe(200);
    return await pubRes.json();
  }
  return created;
}

test.describe("Step 15 — Job Details, Company Directory & Customer Completion", () => {
  test("guest discovery -> job detail -> SEO/JSON-LD -> company directory -> login -> onboarding return", async ({
    browser,
    isMobile,
  }) => {
    const adminCtx = await browser.newContext();
    await createAccountAndSignIn(adminCtx, "admin", "Step15 Guest Admin");
    const roleRows = (
      await db.query(
        `select id, category_id from public.job_roles
         where id = 'product-designer' and is_enabled = true limit 1`,
      )
    ).rows;
    const pdRole = roleRows[0];
    expect(pdRole).toBeTruthy();

    const tag = randomUUID().slice(0, 6);
    const coActive = await adminCreateCompany(adminCtx, `Notion E2E ${tag}`, {
      industry: "Productivity",
    });
    const coPeer = await adminCreateCompany(adminCtx, `Cloudflare E2E ${tag}`, {
      industry: "Security",
    });
    const coInactive = await adminCreateCompany(
      adminCtx,
      `Inactive Stealth ${tag}`,
      { status: "inactive" },
    );

    const jobTitle = `Senior Product Designer ${tag}`;
    const peerTitle = `Staff Product Designer ${tag}`;
    const jMain = await adminCreateJob(adminCtx, {
      companyId: coActive.id,
      title: jobTitle,
      workplaceType: "hybrid",
      normalizedRoleId: pdRole.id,
      jobCategoryId: pdRole.category_id,
    });
    // Not new any more, which changes nothing about the apply link.
    await setFoundDaysAgo(db, jMain.job.id, 3);
    await adminCreateJob(adminCtx, {
      companyId: coPeer.id,
      title: peerTitle,
      workplaceType: "remote",
      remoteEligibility: "worldwide",
      normalizedRoleId: pdRole.id,
      jobCategoryId: pdRole.category_id,
    });

    const custCreds = await createVerifiedUnonboardedAccount(
      adminCtx,
      `E2E Customer ${tag}`,
    );

    const guestCtx = await browser.newContext();
    const page = await guestCtx.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    try {
      // Grant clipboard permission cleanly on Chromium
      await guestCtx
        .grantPermissions(["clipboard-read", "clipboard-write"])
        .catch(() => {});

      // 1. Explore opens the details panel and preserves the feed URL.
      await page.goto(`/explore?q=${tag}`);
      const jobLink = page.getByRole("link", { name: jobTitle, exact: true });
      const feedUrl = page.url();
      await jobLink.click();
      const jobPanel = page.getByRole("dialog", { name: jobTitle });
      const readMore = "Read full description";
      // A guest gets two lines; the rest is for Premium.
      // With the launch offer, all but the apply link.
      await expect(
        jobPanel.getByText(FREE_TRIAL_ON ? readMore : "Full job details"),
      ).toBeVisible();
      await expect(
        jobPanel.getByText(FREE_TRIAL_ON ? "Full job details" : readMore),
      ).toHaveCount(0);
      await expect(page).toHaveURL(feedUrl);
      await page.keyboard.press("Escape");
      await expect(jobPanel).toBeHidden();
      await expect(jobLink).toBeFocused();
      await jobLink.click();
      await jobPanel.getByRole("link", { name: "Open full job page" }).click();
      await expect(page).toHaveURL(new RegExp(`/jobs/.*-${jMain.job.id}$`));

      const canonicalPath = new URL(page.url()).pathname;

      // 2. The guest's job page: no description, pay or requirements
      await expect(
        page.getByRole("heading", { name: jobTitle, exact: true }),
      ).toBeVisible();
      await expect(
        page.getByText(FREE_TRIAL_ON ? readMore : "Full job details"),
      ).toBeVisible();
      for (const locked of ["end-to-end delivery", "150,000"])
        expect((await page.content()).includes(locked)).toBe(FREE_TRIAL_ON);
      await expect(
        page.getByRole("link", { name: peerTitle }).first(),
      ).toBeVisible();

      // 3. Server-rendered HTML SEO, no JobPosting data + Canonical redirect from old slug
      const htmlRes = await page.request.get(canonicalPath, {
        headers: { accept: "text/html" },
      });
      expect(htmlRes.status()).toBe(200);
      const htmlBody = await htmlRes.text();
      expect(htmlBody).toContain(
        `${jobTitle} at ${coActive.name}, San Francisco | ApplyStraight`,
      );
      expect(htmlBody).toContain(
        `rel="canonical" href="${origin}${canonicalPath}"`,
      );
      expect(htmlBody).not.toContain('"@type":"JobPosting"');
      expect(htmlBody).toContain('"@type":"BreadcrumbList"');
      expect(htmlBody).not.toContain('"directApply":true');
      expect(htmlBody).not.toContain("SECRET_JOB_NOTE");

      const oldSlugRes = await page.request.get(
        `/jobs/outdated-title-${jMain.job.id}`,
        {
          headers: { accept: "text/html" },
          maxRedirects: 0,
        },
      );
      expect(oldSlugRes.status()).toBe(301);
      expect(oldSlugRes.headers()["location"]).toBe(
        `${origin}${canonicalPath}`,
      );

      // 4. Share job. A guest never gets the apply link, however old the job is.
      await page.getByRole("button", { name: /Share/i }).first().click();
      await expect(
        page.getByRole("link", { name: /Apply directly/i }),
      ).toHaveCount(0);
      await expect(
        page.locator("a:visible", { hasText: applyButton }).first(),
      ).toBeVisible();

      // 5. Company Profile & Company Directory checks
      await expect(
        page.getByText("View company profile").first(),
      ).toBeVisible();
      await page.goto(`/companies/${coActive.slug}`);
      await expect(page).toHaveURL(new RegExp(`/companies/${coActive.slug}`));
      await expect(
        page.getByRole("heading", {
          name: `${coActive.name} jobs`,
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: jobTitle, exact: true }),
      ).toBeVisible();

      await page.goto("/companies");
      await expect(
        page.getByRole("heading", { name: "Companies" }),
      ).toBeVisible();
      const dirSearch = page.getByRole("searchbox", {
        name: "Search companies",
      });
      await dirSearch.fill(tag);
      await expect(
        page.getByRole("heading", { name: coActive.name, exact: true }),
      ).toBeVisible();
      // Inactive stealth company is strictly excluded
      await expect(
        page.getByRole("heading", { name: coInactive.name, exact: true }),
      ).toHaveCount(0);

      // 6. Responsive horizontal overflow & mobile sticky apply bar checks
      await page.goto(canonicalPath);
      for (const width of [320, 360, 390, 430, 768, 1024, 1440, 1920]) {
        await page.setViewportSize({ width, height: 844 });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 1,
        );
        expect(
          overflow,
          `Overflow detected on ${canonicalPath} at ${width}px`,
        ).toBe(false);
      }
      if (isMobile) {
        await page.setViewportSize({ width: 390, height: 844 });
        const applyBox = await page
          .getByRole("region", { name: "Apply action bar" })
          .getByRole("link", { name: applyButton })
          .boundingBox();
        expect(applyBox?.height ?? 0).toBeGreaterThanOrEqual(44);
      }

      // 7. Login with next canonical return URL -> Onboarding -> Returns to canonical job detail!
      await page.goto(`/login?next=${encodeURIComponent(canonicalPath)}`);
      await page.getByLabel("Email address").fill(custCreds.email);
      await page
        .getByLabel("Password", { exact: true })
        .fill(custCreds.password);
      await page.getByRole("button", { name: /^Sign in$/i }).click();

      // The quiz comes first and keeps the job as its return address.
      await expect(page).toHaveURL(
        `/onboarding/role?next=${encodeURIComponent(canonicalPath)}`,
      );
      await page
        .getByRole("group", { name: "Popular roles" })
        .getByRole("button")
        .first()
        .click();
      await page.getByRole("button", { name: "Continue" }).click();
      await chooseWorkStyle(page, "Remote");
      // Then straight back to the job.
      await expect(page).toHaveURL(canonicalPath, { timeout: 20000 });

      // With Premium: sanitized full description, headings, pay, XSS safety
      await db.query(
        `insert into public.customer_subscriptions
           (user_id, mode, provider_subscription_id, product_id, status, current_period_end)
         values ($1::uuid, 'test', 'sub_completion_' || $1::uuid::text, 'pdt_test_monthly', 'active', now() + interval '7 days')`,
        [custCreds.userId],
      );
      await page.reload();
      await page.getByText(readMore, { exact: true }).click();
      await expect(
        page.getByRole("heading", { name: "Responsibilities" }),
      ).toBeVisible();
      await expect(
        page.getByText("Lead end-to-end delivery", { exact: true }),
      ).toBeVisible();
      await expect(
        page.evaluate(() => (window as any).__xss),
      ).resolves.toBeUndefined();
      await expect(page.getByText("150,000 to 190,000").first()).toBeVisible();

      // One visible apply link, and its click is counted.
      await expect(
        page.locator("a:visible", { hasText: "Apply directly" }).first(),
      ).toBeVisible();
      const applyLinks = await page
        .getByRole("link", { name: /Apply directly/i })
        .all();
      const visibleApplyLinks = [];
      for (const link of applyLinks) {
        if (await link.isVisible()) visibleApplyLinks.push(link);
      }
      expect(visibleApplyLinks).toHaveLength(1);
      const applyLink = visibleApplyLinks[0];
      await expect(applyLink).toHaveAttribute("target", "_blank");
      await expect(applyLink).toHaveAttribute("rel", /noopener/);

      const clickReqPromise = page.waitForResponse(
        (res) =>
          res.url().includes(`/api/jobs/${jMain.job.id}/apply-click`) &&
          res.request().method() === "POST",
      );
      await applyLink.evaluate((el) =>
        el.dispatchEvent(new MouseEvent("click", { bubbles: true })),
      );
      const clickRes = await clickReqPromise;
      expect(clickRes.status()).toBe(202);

      expect(errors).toEqual([]);
    } finally {
      await db.query('delete from directapply_auth."user" where id = $1', [
        custCreds.userId,
      ]);
      await guestCtx.close();
      await adminCtx.close();
    }
  });

  test("authenticated admin lifecycle (410/404/sitemap) and customer job reporting", async ({
    browser,
  }) => {
    const adminCtx = await browser.newContext();
    await createAccountAndSignIn(adminCtx, "admin", "Lifecycle15 Admin");
    const pdRole = (
      await db.query(
        "select id, category_id from public.job_roles where id = 'product-designer' and is_enabled = true limit 1",
      )
    ).rows[0];

    const tag = randomUUID().slice(0, 6);
    const co = await adminCreateCompany(adminCtx, `Lifecycle15 Co ${tag}`);
    const titleOrig = `Product Designer Lifecycle15 ${tag}`;
    const titleOverride = `Lead Product Designer Lifecycle15 ${tag}`;

    const job1 = await adminCreateJob(adminCtx, {
      companyId: co.id,
      title: titleOrig,
      normalizedRoleId: pdRole.id,
      jobCategoryId: pdRole.category_id,
    });

    const custCtx = await browser.newContext();
    const cust = await createAccountAndSignIn(
      custCtx,
      "user",
      `Lifecycle Tester ${tag}`,
    );
    await custCtx.request.post("/api/customer/onboarding/complete", {
      headers: { origin },
      data: { open_to_any_role: true, open_to_any_location: true },
    });

    // The apply link needs Premium.
    await db.query(
      `insert into public.customer_subscriptions
         (user_id, mode, provider_subscription_id, product_id, status, current_period_end)
       values ($1::uuid, 'test', 'sub_lifecycle_' || $1::uuid::text, 'pdt_test_monthly', 'active', now() + interval '7 days')`,
      [cust.userId],
    );

    const page = await custCtx.newPage();
    try {
      await page.goto(`/explore?q=${tag}`);
      await expect(
        page.getByRole("button", { name: "Account menu", exact: true }).first(),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: titleOrig, exact: true }),
      ).toBeVisible();

      // Submit a Customer Job Report on job1
      await page.goto(`/jobs/${job1.job.id}`);
      await page
        .getByRole("button", { name: /Report incorrect or expired listing/i })
        .click();
      const reportDialog = page.getByRole("dialog");
      await reportDialog
        .getByLabel("Additional details (optional)")
        .fill(`E2E report note ${tag}`);
      await reportDialog
        .getByRole("button", { name: /Submit report/i })
        .click();
      await expect(page.getByText(/Report submitted/i)).toBeVisible();

      // Admin overrides job1 title -> detail & canonical slug update immediately
      let version = job1.job.version;
      const ovRes = await adminCtx.request.post(
        `/api/admin/jobs/${job1.job.id}/overrides`,
        {
          headers: { origin },
          data: {
            expected_version: version,
            values: { title_normalized: titleOverride },
            reason: "Step 15 override propagation check",
          },
        },
      );
      expect(ovRes.status()).toBe(200);
      version = (await ovRes.json()).job.version;

      await page.reload();
      await expect(
        page.getByRole("heading", { name: titleOverride, exact: true }),
      ).toBeVisible();

      // Admin closes job1 -> disappears from search & sitemap, a closed page for 30 days, Saved marks No longer available
      const closeRes = await adminCtx.request.post(
        `/api/admin/jobs/${job1.job.id}/actions`,
        {
          headers: { origin },
          data: {
            action: "close",
            expected_version: version,
            reason: "Role filled by employer",
          },
        },
      );
      expect(closeRes.status()).toBe(200);
      version = (await closeRes.json()).job.version;

      const closedDoc = await page.request.get(`/jobs/${job1.job.id}`, {
        headers: { accept: "text/html" },
      });
      expect(closedDoc.status()).toBe(200);
      const closedHtml = await closedDoc.text();
      expect(closedHtml).toContain('content="noindex, follow"');
      expect(closedHtml).toContain("This job has closed");
      expect(closedHtml).not.toContain('"@type":"JobPosting"');

      const sitemapAfterClose = await (
        await page.request.get("/sitemaps/jobs-1.xml")
      ).text();
      expect(sitemapAfterClose).not.toContain(job1.job.id);

      await page.goto(`/jobs/${job1.job.id}`);
      await expect(page.getByText("No longer available").first()).toBeVisible();

      // Reopen -> Detail & Sitemap restore automatically
      const reopenRes = await adminCtx.request.post(
        `/api/admin/jobs/${job1.job.id}/actions`,
        {
          headers: { origin },
          data: {
            action: "reopen",
            expected_version: version,
            reason: "Reopened for E2E verification",
          },
        },
      );
      expect(reopenRes.status()).toBe(200);
      version = (await reopenRes.json()).job.version;

      await page.reload();
      await expect(
        page.getByRole("link", {
          name: `Apply directly on ${co.name} official website (opens in a new tab)`,
          exact: true,
        }),
      ).toBeVisible();

      // Hide -> 404 detail & removed from Explore
      const hideRes = await adminCtx.request.post(
        `/api/admin/jobs/${job1.job.id}/actions`,
        {
          headers: { origin },
          data: {
            action: "hide",
            expected_version: version,
            reason: "Hide for privacy verification",
          },
        },
      );
      expect(hideRes.status()).toBe(200);

      const hiddenDoc = await page.request.get(`/jobs/${job1.job.id}`, {
        headers: { accept: "text/html" },
      });
      expect(hiddenDoc.status()).toBe(404);
      await page.goto(`/explore?q=${tag}`);
      await expect(
        page.getByRole("heading", { name: titleOverride, exact: true }),
      ).toHaveCount(0);

      // Admin opens Customer Reports UI & Dashboard analytics -> resolves report!
      const adminPage = await adminCtx.newPage();
      await adminPage.goto("/admin/dashboard");
      await expect(adminPage.getByText("Customer engagement")).toBeVisible();
      await adminPage.goto("/admin/jobs/reports");
      await expect(adminPage.getByText(`E2E report note ${tag}`)).toBeVisible();
      await adminPage
        .getByRole("button", { name: /^Resolve$/i })
        .first()
        .click();
      await adminPage
        .getByRole("dialog")
        .getByLabel("Reason")
        .fill("Verified with employer");
      await adminPage.getByRole("button", { name: "Confirm" }).click();
      await expect(
        adminPage.getByText(/Report marked Resolved/i),
      ).toBeVisible();
      await adminPage.close();
    } finally {
      // Remove this fixture's reports before its users so ON DELETE SET NULL
      // does not invoke the immutable report-update guard during test cleanup.
      await db.query(
        "delete from public.job_reports where reported_by_user_id = $1",
        [cust.userId],
      );
      await db.query('delete from directapply_auth."user" where id = $1', [
        cust.userId,
      ]);
      await custCtx.close();
      await adminCtx.close();
    }
  });
});
