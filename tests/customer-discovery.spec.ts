import { testOrigin, testDatabasePort } from "./qa-env";
import { expect, test, type BrowserContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { getFixedDailyWindow } from "../src/shared/jobs-discovery";

const origin = testOrigin;
const dbConfig = {
  host: "127.0.0.1",
  port: testDatabasePort,
  user: "postgres",
  database: "postgres",
  password: process.env.DIRECTAPPLY_TEST_DB_PASSWORD,
};
const db = new Pool(dbConfig);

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
  const email = `e2e-${randomUUID()}@example.test`;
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

async function adminCreateCompany(context: BrowserContext, name: string) {
  const unique = randomUUID().slice(0, 8);
  const res = await context.request.post("/api/admin/companies", {
    headers: { origin },
    data: {
      name: `${name} ${unique}`,
      website_url: `https://co-${unique}.example.test`,
      careers_url: `https://co-${unique}.example.test/careers`,
      headquarters_country: "United States",
      status: "active",
    },
  });
  expect(res.status(), await res.text()).toBe(201);
  return await res.json();
}

async function adminCreateAndPublishJob(
  context: BrowserContext,
  params: {
    companyId: string;
    title: string;
    locationRaw: string;
    workplaceType: "remote" | "hybrid" | "onsite";
    remoteEligibility?:
      | "worldwide"
      | "country_restricted"
      | "region_restricted"
      | "location_restricted"
      | "unknown";
    remoteCountries?: string[];
    remoteRegions?: string[];
    employmentType?: "full_time" | "contract" | "part_time" | "internship";
    seniorityLevel?: "entry" | "mid" | "senior" | "lead";
    normalizedRoleId?: string;
    jobCategoryId?: string;
    publish?: boolean;
  },
) {
  const createRes = await context.request.post("/api/admin/jobs", {
    headers: { origin },
    data: {
      company_id: params.companyId,
      input: {
        title: params.title,
        description_html: `<p>${params.title} building reliable customer experiences.</p>`,
        location_raw: params.locationRaw,
        apply_url: `https://careers.example.test/jobs/${randomUUID()}`,
        source_published_at: new Date().toISOString(),
      },
      selections: {
        workplace_type: params.workplaceType,
        remote_eligibility: params.remoteEligibility ?? "unknown",
        remote_eligible_countries: params.remoteCountries ?? [],
        remote_eligible_regions: params.remoteRegions ?? [],
        employment_type: params.employmentType ?? "full_time",
        seniority_level: params.seniorityLevel ?? "mid",
        ...(params.normalizedRoleId
          ? { normalized_role_id: params.normalizedRoleId }
          : {}),
        ...(params.jobCategoryId
          ? { job_category_id: params.jobCategoryId }
          : {}),
      },
      visibility_status: "draft",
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
          reason: "E2E discovery test publication",
        },
      },
    );
    expect(pubRes.status(), await pubRes.text()).toBe(200);
    return await pubRes.json();
  }
  return created;
}

async function resetDatasetToSeededTaxonomy() {
  // Find active taxonomy IDs for Product Designer & Software Engineer
  const { rows: roles } = await db.query(
    `select id, category_id, name from public.job_roles
     where id in ('product-designer', 'ux-designer', 'software-engineer', 'product-marketing-manager')
       and is_enabled = true`,
  );
  return new Map(roles.map((r) => [String(r.id), r]));
}

test.describe("Step 14 — Customer job discovery, search, filtering and personalized matching", () => {
  test("guest discovery journey, pagination, dynamic facets, and responsive layout", async ({
    browser,
    isMobile,
  }) => {
    const adminCtx = await browser.newContext();
    await createAccountAndSignIn(adminCtx, "admin", "Discovery Admin");
    const taxonomy = await resetDatasetToSeededTaxonomy();
    const pdRole = taxonomy.get("product-designer");
    const sweRole = taxonomy.get("software-engineer");
    expect(pdRole).toBeTruthy();
    expect(sweRole).toBeTruthy();

    const tag = randomUUID().slice(0, 6);
    const leadTitle = `Lead Product Designer Global ${tag}`;
    const draftTitle = `Secret Draft Opportunity ${tag}`;
    const coA = await adminCreateCompany(adminCtx, "Nova Design Labs");
    const coB = await adminCreateCompany(adminCtx, "EuroStack Systems");

    // Seed 22 eligible roles to exercise cursor Load More pagination plus 1 draft role that must stay hidden
    await adminCreateAndPublishJob(adminCtx, {
      companyId: coA.id,
      title: leadTitle,
      locationRaw: "Remote",
      workplaceType: "remote",
      remoteEligibility: "worldwide",
      normalizedRoleId: pdRole?.id,
      jobCategoryId: pdRole?.category_id,
      seniorityLevel: "lead",
    });
    for (let i = 1; i <= 20; i++) {
      await adminCreateAndPublishJob(adminCtx, {
        companyId: coB.id,
        title: `Platform Software Engineer ${tag} ${i}`,
        locationRaw: "Berlin, Germany",
        workplaceType: "hybrid",
        normalizedRoleId: sweRole?.id,
        jobCategoryId: sweRole?.category_id,
        seniorityLevel: "senior",
      });
    }
    await adminCreateAndPublishJob(adminCtx, {
      companyId: coA.id,
      title: draftTitle,
      locationRaw: "London, UK",
      workplaceType: "onsite",
      normalizedRoleId: pdRole?.id,
      jobCategoryId: pdRole?.category_id,
      publish: false,
    });

    const guestCtx = await browser.newContext();
    const page = await guestCtx.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    try {
      // 1. Landing -> Explore jobs CTA
      await page.goto("/");
      await page
        .getByRole("link", { name: /Explore jobs/i })
        .first()
        .click();
      await expect(page).toHaveURL(/\/explore/);
      await expect(
        page.getByRole("heading", { name: /Explore jobs/i }),
      ).toBeVisible();

      // Secret draft never appears
      await expect(page.getByRole("heading", { name: draftTitle })).toHaveCount(
        0,
      );

      // 2. Test Load more cursor pagination (default limit=20 across >=21 eligible roles)
      const loadMoreBtn = page.getByRole("button", { name: /Load more jobs/i });
      await expect(loadMoreBtn).toBeVisible();
      await loadMoreBtn.click();
      await expect(
        page.getByRole("heading", { name: leadTitle }),
      ).toBeVisible();

      // 3. Search input + suggestions + Escape
      const searchBox = page.getByRole("searchbox", { name: "Search jobs" });
      await searchBox.fill("Product Designer");
      const suggestionListbox = page.getByRole("listbox", {
        name: "Job search suggestions",
      });
      await expect(suggestionListbox).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(suggestionListbox).not.toBeVisible();

      await searchBox.fill(leadTitle);
      await page.getByRole("button", { name: "Search", exact: true }).click();
      await expect(page).toHaveURL(new RegExp(tag));
      await expect(
        page.getByRole("heading", { name: leadTitle }),
      ).toBeVisible();

      // Reload persistence check
      await page.reload();
      await expect(
        page.getByRole("heading", { name: leadTitle }),
      ).toBeVisible();

      // 4. Filter via responsive control (mobile drawer OR desktop sidebar) on same searched query
      if (isMobile) {
        const drawerTrigger = page.getByRole("button", { name: /^Filters\b/i });
        const box = await drawerTrigger.boundingBox();
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
        await drawerTrigger.click();
        const remoteCb = page
          .getByRole("dialog")
          .getByRole("checkbox", { name: /Remote/i })
          .first();
        await remoteCb.click();
        await page
          .getByRole("dialog")
          .getByRole("button", { name: /Apply filters/i })
          .click();
      } else {
        const filtersAside = page.getByRole("region", {
          name: "Job filters",
          exact: true,
        });
        const headerTitle = filtersAside.getByRole("heading", { level: 1 });
        const searchSubmit = filtersAside.getByRole("button", {
          name: "Search",
          exact: true,
        });
        const workplace = filtersAside.getByRole("button", {
          name: "Filter by workplace",
        });
        const moreFilters = filtersAside.getByRole("button", {
          name: /More filters/i,
        });
        const [
          titleRect,
          searchRect,
          submitRect,
          wpRect,
          moreRect,
          wpStyle,
          moreStyle,
        ] = await Promise.all([
          headerTitle.boundingBox(),
          searchBox.boundingBox(),
          searchSubmit.boundingBox(),
          workplace.boundingBox(),
          moreFilters.boundingBox(),
          workplace.evaluate((el) => {
            const st = getComputedStyle(el);
            return {
              h: st.height,
              bg: st.backgroundColor,
              border: st.borderTopColor,
              weight: st.fontWeight,
              radius: st.borderRadius,
            };
          }),
          moreFilters.evaluate((el) => {
            const st = getComputedStyle(el);
            return {
              h: st.height,
              bg: st.backgroundColor,
              border: st.borderTopColor,
              weight: st.fontWeight,
              radius: st.borderRadius,
            };
          }),
        ]);
        expect(moreStyle).toEqual(wpStyle);
        expect(
          Math.abs((searchRect?.y ?? 0) - (submitRect?.y ?? 99)),
        ).toBeLessThan(2);
        expect(Math.abs((wpRect?.y ?? 0) - (moreRect?.y ?? 99))).toBeLessThan(
          2,
        );
        expect(wpRect?.x ?? 0).toBeGreaterThan(titleRect?.x ?? 0);
        expect(titleRect?.y ?? 0).toBeLessThan(searchRect?.y ?? 0);
        expect(wpRect?.y ?? 0).toBeGreaterThan(searchRect?.y ?? 0);
        await expect(
          page.getByRole("searchbox", { name: "Search jobs" }),
        ).toHaveCSS("height", "44px");
        await moreFilters.click();
        const sortSelect = filtersAside.getByRole("combobox", {
          name: /Sort jobs by/i,
        });
        await expect(sortSelect).toBeVisible();
        await expect(
          filtersAside.getByRole("combobox", {
            name: /Discovered time window/i,
          }),
        ).toBeVisible();
        const sortStyle = await sortSelect.evaluate((el) => {
          const st = getComputedStyle(el);
          return {
            h: st.height,
            bg: st.backgroundColor,
            border: st.borderTopColor,
            weight: st.fontWeight,
            radius: st.borderRadius,
          };
        });
        expect(sortStyle).toEqual(wpStyle);
        const asideBox = await filtersAside.boundingBox();
        const panelFieldsets = await filtersAside.locator("fieldset").all();
        for (const fs of panelFieldsets) {
          const fsBox = await fs.boundingBox();
          if (fsBox && asideBox) {
            expect(fsBox.x + fsBox.width).toBeLessThanOrEqual(
              asideBox.x + asideBox.width + 1,
            );
          }
        }
        await expect(workplace).toHaveText("All workplaces");
        await workplace.click();
        await page
          .getByRole("checkbox", { name: /Remote/i })
          .first()
          .click();
        await page.keyboard.press("Escape");
      }
      await expect(page).toHaveURL(/workplace=remote/);
      await expect(
        page.getByRole("heading", { name: leadTitle }),
      ).toBeVisible();

      // Active chip + Clear filters resets URL back to /explore
      await page
        .getByRole("button", { name: /Clear filters/i })
        .first()
        .click();
      await expect(page).toHaveURL(/\/explore$/);

      // The previous home URL opens the unified Jobs feed.
      await page.goto("/home");
      await expect(page).toHaveURL(/\/explore$/);
      await expect(
        page.getByRole("heading", { name: "Explore jobs" }),
      ).toBeVisible();

      // 6. Responsive overflow sweep (320 -> 1920)
      for (const width of [320, 360, 390, 430, 768, 1024, 1440, 1920]) {
        await page.setViewportSize({ width, height: 844 });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 1,
        );
        expect(
          overflow,
          `Horizontal overflow detected on /home at width ${width}px`,
        ).toBe(false);
      }
      await page.goto("/explore");
      for (const width of [320, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 844 });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 1,
        );
        expect(
          overflow,
          `Horizontal overflow detected on /explore at width ${width}px`,
        ).toBe(false);
      }

      expect(errors).toEqual([]);
    } finally {
      await guestCtx.close();
      await adminCtx.close();
    }
  });

  test("authenticated Persona A matching, US remote India safety, uncertain separation, and instant preference reactivity", async ({
    browser,
  }) => {
    const adminCtx = await browser.newContext();
    await createAccountAndSignIn(adminCtx, "admin", "Matching Admin");
    const taxonomy = await resetDatasetToSeededTaxonomy();
    const pdRole = taxonomy.get("product-designer");
    const uxRole = taxonomy.get("ux-designer");
    const sweRole = taxonomy.get("software-engineer");
    expect(pdRole && uxRole && sweRole).toBeTruthy();

    const tag = randomUUID().slice(0, 6);
    const blrTitle = `Bengaluru Product Designer Confirmed ${tag}`;
    const usOnlyTitle = `US Only Remote Product Designer Excluded ${tag}`;
    const unclearTitle = `Unclear Remote UX Designer Broader ${tag}`;
    const berlinTitle = `Berlin Software Engineer For Switched User ${tag}`;

    const co = await adminCreateCompany(adminCtx, "Persona Match Corp");
    await adminCreateAndPublishJob(adminCtx, {
      companyId: co.id,
      title: blrTitle,
      locationRaw: "Bengaluru, India",
      workplaceType: "hybrid",
      normalizedRoleId: pdRole?.id,
      jobCategoryId: pdRole?.category_id,
      seniorityLevel: "mid",
    });
    await adminCreateAndPublishJob(adminCtx, {
      companyId: co.id,
      title: usOnlyTitle,
      locationRaw: "San Francisco, United States",
      workplaceType: "remote",
      remoteEligibility: "country_restricted",
      remoteCountries: ["US"],
      normalizedRoleId: pdRole?.id,
      jobCategoryId: pdRole?.category_id,
      seniorityLevel: "mid",
    });
    await adminCreateAndPublishJob(adminCtx, {
      companyId: co.id,
      title: unclearTitle,
      locationRaw: "Remote",
      workplaceType: "remote",
      remoteEligibility: "unknown",
      normalizedRoleId: uxRole?.id,
      jobCategoryId: uxRole?.category_id,
      seniorityLevel: "mid",
    });
    await adminCreateAndPublishJob(adminCtx, {
      companyId: co.id,
      title: berlinTitle,
      locationRaw: "Berlin, Germany",
      workplaceType: "remote",
      remoteEligibility: "region_restricted",
      remoteRegions: ["Europe"],
      normalizedRoleId: sweRole?.id,
      jobCategoryId: sweRole?.category_id,
      seniorityLevel: "senior",
    });

    const custCtx = await browser.newContext();
    const custAccount = await createAccountAndSignIn(
      custCtx,
      "user",
      "Persona A Tester",
    );
    // Complete onboarding via authenticated customer API with Persona A constraints
    const completeRes = await custCtx.request.post(
      "/api/customer/onboarding/complete",
      {
        headers: { origin },
        data: {
          experience_level: "mid",
          open_to_any_role: false,
          roles: [{ normalized_role_id: pdRole!.id }],
          open_to_any_location: false,
          locations: [
            {
              location_type: "city",
              country_code: "IN",
              country_name: "India",
              city: "Bengaluru",
            },
          ],
          workplace_types: ["remote", "hybrid"],
          employment_types: ["full_time"],
        },
      },
    );
    expect(completeRes.status()).toBe(200);

    const page = await custCtx.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    try {
      await page.goto("/home");
      await expect(
        page.getByRole("heading", { name: /Welcome back, Persona A Tester/i }),
      ).toBeVisible();

      const forYouSection = page.getByRole("region", {
        name: "Recommended for you",
      });
      await expect(
        forYouSection.getByRole("heading", { name: blrTitle }),
      ).toBeVisible();
      await expect(
        forYouSection.getByText("Matches your preferred role").first(),
      ).toBeVisible();

      // US-only remote must NOT appear for India user
      await expect(
        forYouSection.getByRole("heading", { name: usOnlyTitle }),
      ).toHaveCount(0);

      // Unknown remote restriction is still shown in the same list
      await expect(
        forYouSection.getByRole("heading", { name: unclearTitle }),
      ).toBeVisible();

      // Update preferences to Software Engineer + Germany
      const prefUpdateRes = await custCtx.request.put(
        "/api/customer/preferences",
        {
          headers: { origin },
          data: {
            experience_level: "senior",
            open_to_any_role: false,
            roles: [{ normalized_role_id: sweRole!.id }],
            open_to_any_location: false,
            locations: [
              {
                location_type: "country",
                country_code: "DE",
                country_name: "Germany",
              },
            ],
            workplace_types: ["remote"],
            employment_types: ["full_time"],
          },
        },
      );
      expect(prefUpdateRes.status()).toBe(200);

      await page.reload();
      await expect(
        forYouSection.getByRole("heading", { name: berlinTitle }),
      ).toBeVisible();
      expect(errors).toEqual([]);
    } finally {
      await db.query('delete from directapply_auth."user" where id = $1', [
        custAccount.userId,
      ]);
      await custCtx.close();
      await adminCtx.close();
    }
  });

  test("admin to customer live publication, override propagation, hide, restore, close, and weight settings", async ({
    browser,
  }) => {
    const adminCtx = await browser.newContext();
    await createAccountAndSignIn(adminCtx, "admin", "Lifecycle Admin");
    const taxonomy = await resetDatasetToSeededTaxonomy();
    const pdRole = taxonomy.get("product-designer");
    expect(pdRole).toBeTruthy();

    const tag = randomUUID().slice(0, 6);
    const draftJobTitle = `Lifecycle Alpha Designer Draft ${tag}`;
    const overrideJobTitle = `Lifecycle Override Remote Designer ${tag}`;
    const co = await adminCreateCompany(adminCtx, "Lifecycle Verification Co");
    const created = await adminCreateAndPublishJob(adminCtx, {
      companyId: co.id,
      title: draftJobTitle,
      locationRaw: "London, UK",
      workplaceType: "onsite",
      normalizedRoleId: pdRole?.id,
      jobCategoryId: pdRole?.category_id,
      publish: false,
    });
    const jobId = created.job.id as string;

    const custPage = await (await browser.newContext()).newPage();
    try {
      // Draft is strictly excluded
      await custPage.goto(`/explore?q=${tag}`);
      await expect(
        custPage.getByRole("heading", { name: draftJobTitle }),
      ).toHaveCount(0);

      // Admin publish -> immediately visible
      const pubRes = await adminCtx.request.post(
        `/api/admin/jobs/${jobId}/actions`,
        {
          headers: { origin },
          data: {
            action: "publish",
            expected_version: created.job.version,
            reason: "Lifecycle step publish",
          },
        },
      );
      expect(pubRes.status()).toBe(200);
      let currentJob = (await pubRes.json()).job;

      await custPage.reload();
      await expect(
        custPage.getByRole("heading", { name: draftJobTitle }),
      ).toBeVisible();

      // Admin override title & workplace -> immediately reflected
      const overrideRes = await adminCtx.request.post(
        `/api/admin/jobs/${jobId}/overrides`,
        {
          headers: { origin },
          data: {
            expected_version: currentJob.version,
            values: {
              title_normalized: overrideJobTitle,
              workplace_type: "remote",
            },
            reason: "Verify effective override exposure",
          },
        },
      );
      expect(overrideRes.status()).toBe(200);
      currentJob = (await overrideRes.json()).job;

      await custPage.reload();
      await expect(
        custPage.getByRole("heading", { name: overrideJobTitle }),
      ).toBeVisible();

      // Admin hide -> immediately disappears
      const hideRes = await adminCtx.request.post(
        `/api/admin/jobs/${jobId}/actions`,
        {
          headers: { origin },
          data: {
            action: "hide",
            expected_version: currentJob.version,
            reason: "Temporarily hide",
          },
        },
      );
      expect(hideRes.status()).toBe(200);
      currentJob = (await hideRes.json()).job;

      await custPage.reload();
      await expect(
        custPage.getByRole("heading", { name: overrideJobTitle }),
      ).toHaveCount(0);

      // Admin restore -> draft, then re-publish -> immediately reappears
      const restoreRes = await adminCtx.request.post(
        `/api/admin/jobs/${jobId}/actions`,
        {
          headers: { origin },
          data: {
            action: "restore",
            expected_version: currentJob.version,
            reason: "Restore job from hidden to draft",
          },
        },
      );
      expect(restoreRes.status(), await restoreRes.text()).toBe(200);
      currentJob = (await restoreRes.json()).job;

      const republishRes = await adminCtx.request.post(
        `/api/admin/jobs/${jobId}/actions`,
        {
          headers: { origin },
          data: {
            action: "publish",
            expected_version: currentJob.version,
            reason: "Re-publish restored job",
          },
        },
      );
      expect(republishRes.status(), await republishRes.text()).toBe(200);
      currentJob = (await republishRes.json()).job;

      await custPage.reload();
      await expect(
        custPage.getByRole("heading", { name: overrideJobTitle }),
      ).toBeVisible();

      // Admin close source -> disappears permanently from discovery
      const closeRes = await adminCtx.request.post(
        `/api/admin/jobs/${jobId}/actions`,
        {
          headers: { origin },
          data: {
            action: "close",
            expected_version: currentJob.version,
            reason: "Position filled",
          },
        },
      );
      expect(closeRes.status()).toBe(200);

      await custPage.reload();
      await expect(
        custPage.getByRole("heading", { name: overrideJobTitle }),
      ).toHaveCount(0);

      // Admin matching weights GET + PATCH round-trip
      const cfgGet = await adminCtx.request.get(
        "/api/admin/intelligence/matching",
      );
      expect(cfgGet.status()).toBe(200);
      const cfgBody = await cfgGet.json();
      expect(cfgBody.weights.role_weight).toBe(40);
      const cfgPatch = await adminCtx.request.patch(
        "/api/admin/intelligence/matching",
        {
          headers: { origin },
          data: {
            expected_version: cfgBody.version,
            weights: { ...cfgBody.weights, role_weight: 45 },
          },
        },
      );
      expect(cfgPatch.status()).toBe(200);
      const updatedCfg = await cfgPatch.json();
      expect(updatedCfg.weights.role_weight).toBe(45);
      // Restore default weight
      const cfgRestore = await adminCtx.request.patch(
        "/api/admin/intelligence/matching",
        {
          headers: { origin },
          data: {
            expected_version: updatedCfg.version,
            weights: { ...cfgBody.weights, role_weight: 40 },
          },
        },
      );
      expect(cfgRestore.status()).toBe(200);
    } finally {
      await custPage.context().close();
      await adminCtx.close();
    }
  });

  test("fixed 9 AM to 9 AM IST 24-hour window governs both discovery and pruning", async ({
    browser,
  }) => {
    // 1. Verify exact fixed 9:00 AM IST window math across boundary times
    const afternoonIst = new Date("2026-12-10T08:00:00.000Z"); // 13:30 IST
    expect(getFixedDailyWindow(afternoonIst)).toMatchObject({
      start: new Date("2026-12-10T03:30:00.000Z"),
      end: new Date("2026-12-11T03:30:00.000Z"),
    });

    const beforeNineIst = new Date("2026-12-11T03:29:59.000Z"); // 08:59:59 IST
    expect(getFixedDailyWindow(beforeNineIst)).toMatchObject({
      start: new Date("2026-12-10T03:30:00.000Z"),
      end: new Date("2026-12-11T03:30:00.000Z"),
    });

    const atNineIst = new Date("2026-12-11T03:30:00.000Z"); // 09:00:00 IST
    expect(getFixedDailyWindow(atNineIst)).toMatchObject({
      start: new Date("2026-12-11T03:30:00.000Z"),
      end: new Date("2026-12-12T03:30:00.000Z"),
    });

    const monthRolloverIst = new Date("2026-12-01T03:00:00.000Z"); // 08:30 IST Dec 1
    expect(getFixedDailyWindow(monthRolloverIst)).toMatchObject({
      start: new Date("2026-11-30T03:30:00.000Z"),
      end: new Date("2026-12-01T03:30:00.000Z"),
    });

    // 2. Verify Postgres helper matches shared JS helper
    for (const sample of [
      afternoonIst,
      beforeNineIst,
      atNineIst,
      monthRolloverIst,
    ]) {
      const dbWin = (
        await db.query(
          "select directapply_auth.daily_job_window_start($1::timestamptz, 9, 'Asia/Kolkata') as wstart",
          [sample.toISOString()],
        )
      ).rows[0].wstart as Date;
      expect(dbWin.toISOString()).toBe(
        getFixedDailyWindow(sample).start.toISOString(),
      );
    }

    // 3. Verify GET /api/jobs?discovered=24h and prune_expired_jobs respect the fixed 9 AM - 9 AM boundary
    const adminCtx = await browser.newContext({ baseURL: origin });
    try {
      await createAccountAndSignIn(adminCtx, "admin", "Fixed Window Admin");
      const comp = await adminCreateCompany(adminCtx, "FixedWindowCo");
      const tag = `Fix9am${randomUUID().slice(0, 6)}`;
      const insideJob = await adminCreateAndPublishJob(adminCtx, {
        companyId: comp.id,
        title: `${tag} Inside Cycle Engineer`,
        locationRaw: "Remote",
        workplaceType: "remote",
        remoteEligibility: "worldwide",
      });
      const beforeJob = await adminCreateAndPublishJob(adminCtx, {
        companyId: comp.id,
        title: `${tag} Previous Cycle Engineer`,
        locationRaw: "Remote",
        workplaceType: "remote",
        remoteEligibility: "worldwide",
      });

      const currentWin = getFixedDailyWindow(new Date());
      const insideSeen = new Date(currentWin.start.getTime() + 60_000);
      const beforeSeen = new Date(currentWin.start.getTime() - 60_000);

      const client = await db.connect();
      try {
        await client.query("begin");
        await client.query("set local session_replication_role = replica");
        await client.query(
          "update public.jobs set first_seen_at = $1 where id = $2",
          [insideSeen.toISOString(), insideJob.job.id],
        );
        await client.query(
          "update public.jobs set first_seen_at = $1 where id = $2",
          [beforeSeen.toISOString(), beforeJob.job.id],
        );
        await client.query("commit");
      } catch (err) {
        await client.query("rollback");
        throw err;
      } finally {
        client.release();
      }

      const searchRes = await adminCtx.request.get(
        `/api/jobs?q=${encodeURIComponent(tag)}&discovered=24h`,
      );
      expect(searchRes.status()).toBe(200);
      const body = await searchRes.json();
      const returnedIds = body.items.map((item: { id: string }) => item.id);
      expect(returnedIds).toContain(insideJob.job.id);
      expect(returnedIds).not.toContain(beforeJob.job.id);

      // Pruning removes previous 9 AM - 9 AM cycle jobs while preserving current cycle jobs
      await db.query("select directapply_auth.prune_expired_jobs(24, 1000)");
      const remaining = (
        await db.query(
          "select id from public.jobs where id = any($1::uuid[])",
          [[insideJob.job.id, beforeJob.job.id]],
        )
      ).rows.map((r: { id: string }) => r.id);
      expect(remaining).toContain(insideJob.job.id);
      expect(remaining).not.toContain(beforeJob.job.id);
    } finally {
      await adminCtx.close();
    }
  });
});
