import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { Pool } from "pg";
const port = 5198, dbPort = 55461, password = randomBytes(32).toString("hex"), origin = `http://127.0.0.1:${port}`;
await mkdir("PROJECT_KNOWLEDGE/SCREENSHOTS", { recursive: true });
const child = spawn(process.execPath, ["--experimental-strip-types", "scripts/dev.mjs", "--test"], { windowsHide: true, stdio: ["ignore", "ignore", "ignore"], env: { ...process.env, DIRECTAPPLY_TEST_APP_PORT: String(port), DIRECTAPPLY_TEST_DB_PORT: String(dbPort), DIRECTAPPLY_TEST_MAIL_PORT: "8050", DIRECTAPPLY_TEST_DB_PASSWORD: password } });
let browser, pool;
const records = [];
try {
  for (let i = 0; i < 180; i++) {
    try { if ((await fetch(origin + "/api/auth/ok")).ok) break; } catch {}
    if (i === 179) throw new Error("Isolated screenshot server did not start.");
    await new Promise((done) => setTimeout(done, 500));
  }
  pool = new Pool({ host: "127.0.0.1", port: dbPort, user: "postgres", password, database: "postgres" });
  browser = await chromium.launch();
  const publicContext = await browser.newContext({ baseURL: origin });
  async function account(role) {
    const context = await browser.newContext({ baseURL: origin });
    const email = randomUUID() + "@example.test", accountPassword = randomBytes(20).toString("hex") + "Aa1!";
    const signed = await context.request.post("/api/auth/sign-up/email", { headers: { origin }, data: { name: role === "admin" ? "Documentation Administrator" : "Documentation Customer", email, password: accountPassword } });
    if (signed.status() !== 200) throw new Error("Isolated screenshot fixture account failed.");
    const { user } = await signed.json();
    await pool.query('update directapply_auth."user" set role=$2,"emailVerified"=true where id=$1', [user.id, role]);
    const logged = await context.request.post("/api/auth/sign-in/email", { headers: { origin }, data: { email, password: accountPassword } });
    if (logged.status() !== 200) throw new Error("Screenshot fixture login failed.");
    return context;
  }
  const adminContext = await account("admin"), customerContext = await account("user");
  const examples = [];
  for (const [method, path] of [["GET", "/api/jobs"], ["GET", "/api/companies"], ["GET", "/api/auth/get-session"], ["GET", "/api/admin/users"]]) {
    const response = await publicContext.request.get(path);
    examples.push({ method, path, status: response.status(), content_type: response.headers()["content-type"], body: await response.json(), environment: "Isolated empty fixture database; anonymous request", captured_at: new Date().toISOString() });
  }
  await mkdir("PROJECT_KNOWLEDGE/API-EXAMPLES", { recursive: true });
  await writeFile("PROJECT_KNOWLEDGE/API-EXAMPLES/isolated-responses.json", JSON.stringify(examples, null, 2));
  const shots = [
    [publicContext, "public-landing", "/", "guest", "src/App.tsx", 1440, 1000],
    [publicContext, "customer-explore-mobile", "/explore", "guest", "src/customer/ExplorePage.tsx", 390, 844],
    [publicContext, "customer-companies", "/companies", "guest", "src/customer/CompaniesPages.tsx", 1440, 1000],
    [publicContext, "design-system", "/design-system", "guest", "src/DesignSystem.tsx", 1440, 1000],
    [adminContext, "admin-dashboard", "/admin/dashboard", "QA administrator", "src/admin/Dashboard.tsx", 1440, 1000],
    [adminContext, "admin-companies", "/admin/companies", "QA administrator", "src/admin/companies/CompanyList.tsx", 1440, 1000],
    [adminContext, "admin-intelligence", "/admin/intelligence", "QA administrator", "src/admin/intelligence/IntelligencePage.tsx", 1440, 1000],
    [customerContext, "customer-onboarding", "/onboarding", "QA customer", "src/customer/OnboardingPage.tsx", 390, 844],
  ];
  for (const [context, name, route, user, source, width, height] of shots) {
    const page = await context.newPage(); await page.setViewportSize({ width, height });
    await page.goto(route); await page.locator("h1").first().waitFor({ state: "visible" });
    await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(600);
    const file = name + ".png";
    await page.screenshot({ path: "PROJECT_KNOWLEDGE/SCREENSHOTS/" + file, fullPage: false });
    records.push({ file, route, user, source, viewport: { width, height }, captured_at: new Date().toISOString(), environment: "Disposable fixture database; synthetic accounts; no real customer data" });
    await page.close();
  }
  await writeFile("PROJECT_KNOWLEDGE/SCREENSHOTS/index.json", JSON.stringify(records, null, 2));
  console.log(JSON.stringify({ screenshots: records.length, actual_browser: true, private_customer_data: false }));
} finally { await browser?.close(); await pool?.end(); child.kill("SIGTERM"); }
