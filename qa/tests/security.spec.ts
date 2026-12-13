import { selectOption } from "../../tests/helpers/select";
import { test, expect } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
const environment = JSON.parse(
    await readFile(".local-checks/final-admin/environment.json", "utf8"),
  ),
  root = environment.root,
  origin = environment.base_url;
test("FQA-SECURITY — real customer signup authorization denial and account administration", async ({
  page,
  browser,
}) => {
  const credentials = {
    email: "final-customer-" + randomBytes(5).toString("hex") + "@example.test",
    password: "QA!" + randomBytes(24).toString("base64url"),
  };
  await writeFile(join(root, "qa-customer.json"), JSON.stringify(credentials), {
    mode: 0o600,
  });
  const customer = await browser.newContext({ baseURL: origin }),
    p = await customer.newPage();
  try {
    await p.goto("/auth/sign-up");
    await p
      .getByLabel("Name", { exact: true })
      .fill("Isolated final QA customer");
    await p
      .getByLabel("Email address", { exact: true })
      .fill(credentials.email);
    await p.getByLabel("Password", { exact: true }).fill(credentials.password);
    await p
      .getByLabel("Confirm password", { exact: true })
      .fill(credentials.password);
    await p
      .getByRole("button", { name: "Create account", exact: true })
      .click();
    await expect(p.getByRole("status")).toContainText("verification link");
    await p.goto("http://127.0.0.1:8027/");
    await p
      .locator("article")
      .filter({ hasText: credentials.email })
      .getByRole("link")
      .first()
      .click();
    await p
      .getByRole("button", { name: "Verify email and continue", exact: true })
      .click();
    await expect(p.getByRole("status")).toContainText("Email verified");
    await p.goto("/auth/sign-in");
    await p
      .getByLabel("Email address", { exact: true })
      .fill(credentials.email);
    await p.getByLabel("Password", { exact: true }).fill(credentials.password);
    await p.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(
      p.getByRole("heading", { name: "Your account", exact: true }),
    ).toBeVisible();
    const session = await (
      await customer.request.get("/api/auth/get-session")
    ).json();
    expect(session.user.role).toBe("user");
    const denials = [];
    for (const path of [
      "dashboard",
      "companies",
      "jobs",
      "boards",
      "company-imports",
      "monitoring",
      "users",
      "audit-logs",
      "settings",
      "exports/companies",
    ]) {
      const response = await customer.request.get("/api/admin/" + path);
      expect(response.status()).toBe(403);
      denials.push({ path, status: response.status() });
    }
    expect(
      (
        await customer.request.post("/api/admin/companies/bulk", {
          headers: { origin },
          data: { ids: [], action: "activate" },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await customer.request.patch("/api/admin/settings", {
          headers: { origin },
          data: { version: 1, application_name: "Untrusted" },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await customer.request.post("/api/auth/update-user", {
          headers: { origin },
          data: { role: "admin" },
        })
      ).status(),
    ).toBe(403);
    await p.goto("/admin/dashboard");
    await expect(
      p.getByRole("heading", { name: "Administrator access required" }),
    ).toBeVisible();
    await p.screenshot({
      path: "qa/evidence/final-admin/FQA-CUSTOMER-DENIAL.png",
      fullPage: true,
    });
    const admin = JSON.parse(
      await readFile(join(root, "qa-credentials.json"), "utf8"),
    );
    await page.goto("/admin/login");
    await page.getByLabel("Email address", { exact: true }).fill(admin.email);
    await page.getByLabel("Password", { exact: true }).fill(admin.password);
    await page
      .getByRole("button", { name: "Sign in to admin", exact: true })
      .click();
    await expect(page).toHaveURL(/\/admin\/dashboard$/);
    await page.goto("/admin/users?q=" + encodeURIComponent(credentials.email));
    await page
      .getByRole("button", { name: "Manage " + credentials.email, exact: true })
      .click();
    await selectOption(page.getByLabel("Account action"), "suspend");
    await page
      .getByLabel("Reason", { exact: true })
      .fill("Final isolated QA suspension");
    await page
      .getByRole("button", { name: "Apply account action", exact: true })
      .click();
    await expect
      .poll(async () => (await customer.request.get("/api/profile")).status())
      .toBe(401);
    await selectOption(page.getByLabel("Account action"), "restore");
    await page
      .getByLabel("Reason", { exact: true })
      .fill("Restore dedicated QA customer");
    await page
      .getByRole("button", { name: "Apply account action", exact: true })
      .click();
    await expect(page.getByRole("status")).toContainText(
      "Account action saved",
    );
    await page.screenshot({
      path: "qa/evidence/final-admin/FQA-USER-MANAGEMENT.png",
      fullPage: true,
    });
    const settings = await (
      await page.request.get("/api/admin/settings")
    ).json();
    await page.goto("/admin/settings");
    await page
      .locator('input[name="application_name"]')
      .fill("DirectApply Final QA");
    await page
      .getByRole("button", { name: "Save platform settings", exact: true })
      .click();
    await expect(page.getByRole("status")).toContainText(
      "Platform settings saved",
    );
    const changed = await (
      await page.request.get("/api/admin/settings")
    ).json();
    expect(changed.configuration.application_name).toBe("DirectApply Final QA");
    await page
      .locator('input[name="application_name"]')
      .fill(settings.configuration.application_name);
    await page
      .getByRole("button", { name: "Save platform settings", exact: true })
      .click();
    await expect(page.getByRole("status")).toContainText(
      "Platform settings saved",
    );
    await page.goto("/admin/audit-logs?q=user.suspend");
    await expect(page.getByRole("table")).toContainText("user.suspend");
    await writeFile(
      "qa/evidence/final-admin/live-security.json",
      JSON.stringify(
        {
          status: "Passed",
          customer_email: credentials.email,
          default_role: session.user.role,
          denials,
          session_revoked: true,
          restored: true,
          settings_saved_and_restored: true,
          audit_visible: true,
        },
        null,
        2,
      ),
    );
  } finally {
    await customer.close();
  }
});
