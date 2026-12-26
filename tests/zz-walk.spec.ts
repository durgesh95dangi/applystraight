import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { testOrigin } from "./qa-env";
import { clearLimits, testDb, completeOnboarding, waitForCode, enterCode } from "./code-auth";
const origin = testOrigin;
const db = testDb();
const out = process.env.SHOT_OUT!;
const sizes = [[1440, 900], [390, 844]] as const;
test("shots", async ({ page, browser }, info) => {
  test.setTimeout(600000); await clearLimits(db);
  const ctx = await browser.newContext({ baseURL: origin });
  const email = randomUUID() + "@example.test", password = randomUUID() + "Aa1!";
  const { user } = await (await ctx.request.post("/api/auth/sign-up/email", { headers: { origin }, data: { email, password, name: "Admin Person" } })).json();
  await db.query('update directapply_auth."user" set "emailVerified"=true,role=$1 where id=$2', ["admin", user.id]);
  await ctx.request.post("/api/auth/sign-in/email", { headers: { origin }, data: { email, password } });
  const co = await (await ctx.request.post("/api/admin/companies", { headers: { origin }, data: { name: "Acme Labs", website_url: `https://${randomUUID()}.example.test`, industry: "Technology", headquarters_country: "India", status: "active" } })).json();
  let slug = "", jobId = "";
  for (const t of ["Senior Product Designer", "Product Designer, Growth"]) {
    const { rows } = await db.query("select id from public.job_roles where name='Product Designer' limit 1");
    const job = (await (await ctx.request.post("/api/admin/jobs", { headers: { origin }, data: { company_id: co.id, input: { title: t, description_html: "<h2>About</h2><p>Calm, useful work for <a href='https://example.com'>real customers</a>.</p><ul><li>Design flows</li><li>Ship them</li></ul>", location_raw: "Remote", apply_url: `https://careers.example.test/${randomUUID()}`, source_published_at: new Date().toISOString() }, selections: { workplace_type: "remote", remote_eligibility: "worldwide", remote_eligible_countries: [], remote_eligible_regions: [], employment_type: "full_time", seniority_level: "senior", normalized_role_id: rows[0]?.id }, visibility_status: "draft" } })).json()).job;
    await ctx.request.post(`/api/admin/jobs/${job.id}/actions`, { headers: { origin }, data: { action: "publish", expected_version: job.version, reason: "shots" } });
    jobId = job.id;
  }
  const feed = await (await ctx.request.get("/api/jobs?posted=any")).json(); slug = feed.items?.[0]?.slug ?? feed.items?.[0]?.id ?? "";
  const shoot = async (p: typeof page, name: string, path: string, after?: () => Promise<unknown>) => {
    await p.goto(path).catch(() => {}); await p.waitForTimeout(700);
    for (const [w, h] of sizes) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250);
      if (after) { await after().catch((e) => console.log("AFTER", name, w, e.message.split("\n")[0])); await p.waitForTimeout(500); }
      const r = await p.evaluate(() => {
        const vis = (e: Element) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
        const small = innerWidth < 500 ? [...document.querySelectorAll("main button, main input:not([type=checkbox],[type=radio],[type=hidden]), header button, [role=dialog] button")].filter((e) => vis(e) && e.getBoundingClientRect().height < 36 && !["checkbox", "radio", "switch"].includes(e.getAttribute("role") ?? "")).map((e) => (e.getAttribute("aria-label") || e.textContent || e.tagName).trim().slice(0, 24) + ":" + Math.round(e.getBoundingClientRect().height)).slice(0, 5) : [];
        return { over: document.documentElement.scrollWidth - innerWidth, small };
      });
      if (r.over > 0 || r.small.length) console.log("CHECK", name, w, JSON.stringify(r));
      await p.screenshot({ path: `${out}/${name}-${w}.png`, fullPage: !after }).catch(() => {});
      if (after) await p.keyboard.press("Escape");
    }
  };
  const part = process.env.ZZ_PART;
  if (part === "admin") {
    const p = await ctx.newPage(); p.on("pageerror", (e) => console.log("PAGEERROR", p.url(), e.message.slice(0, 160)));
    for (const x of ["dashboard", "insights", "companies", "companies/new", "companies/import", `companies/${co.id}`, "jobs", "jobs/new", "jobs/duplicates", "jobs/reports", "jobs/review", `jobs/${jobId}`, "integrations", "integrations/add", "sync", "normalization", "methods", "intelligence", "users", "monitoring", "audit-logs", "settings"]) await shoot(p, "a-" + x.replace(co.id, "id").replace(jobId, "id").replace(/\W+/g, "_"), "/admin/" + x);
    await shoot(p, "a-filter", "/admin/jobs", () => p.getByRole("button", { name: /^Filters/ }).click());
    const anon = await (await browser.newContext({ baseURL: origin })).newPage(); await shoot(anon, "a-login", "/admin/login");
  } else {
    const who = `walk-${Date.now()}@example.com`;
    await page.goto("/signup"); await completeOnboarding(page, { signedOut: true, skipPreferences: true });
    await page.getByLabel("Email address").fill(who); await page.getByRole("button", { name: "Send code" }).click();
    await page.waitForTimeout(800); await page.screenshot({ path: `${out}/c-code-1280.png` });
    await enterCode(page, await waitForCode(page.request, who)); await expect(page).toHaveURL(/\/welcome/, { timeout: 20000 });
    page.on("pageerror", (e) => console.log("PAGEERROR", page.url(), e.message.slice(0, 160)));
    for (const x of ["welcome", "onboarding/role", "home", "explore?posted=any", "profile", "profile/edit", "profile/preferences", "profile/settings", "jobs/" + slug, "companies", "companies/" + co.slug, "account", "set-password", "design-system", "pricing", "nope/nothing"]) await shoot(page, "c-" + x.replace(slug || "@", "x").replace(/\W+/g, "_"), "/" + x);
    await shoot(page, "c-filter", "/explore?posted=any", () => page.getByRole("button", { name: /^Filters/ }).click());
    await shoot(page, "c-menu", "/explore?posted=any", () => page.getByRole("button", { name: "Account menu" }).click());
    const anon = await (await browser.newContext({ baseURL: origin })).newPage();
    for (const x of ["login", "signup", "forgot-password", "reset-password?token=x", "auth/sign-in"]) await shoot(anon, "o-" + x.replace(/\W+/g, "_"), "/" + x);
  }
  await db.end();
});
