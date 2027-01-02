import { test, expect } from "@playwright/test";

test.use({ actionTimeout: 15000, navigationTimeout: 30000 });
test.skip(
  ({ isMobile }) => isMobile,
  "Desktop authentication design acceptance",
);

test("authentication cards follow the ApplyStraight design system and reference layout", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  for (const [route, title, screenshot] of [
    ["/auth/sign-in", "Sign in to ApplyStraight", "sign-in"],
    ["/auth/sign-up", "Create your ApplyStraight account", "sign-up"],
    ["/admin/login", "Admin sign in", "admin-sign-in"],
  ]) {
    await page.goto(route);
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    const card = page.locator(".auth-card");
    const box = await card.boundingBox();
    expect(box!.width).toBe(480);
    expect(Math.abs(box!.x + box!.width / 2 - 720)).toBeLessThan(1);
    expect(box!.height).toBeLessThan(904);
    await expect(
      page.getByRole("link", { name: "ApplyStraight home", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: "Main navigation" }),
    ).toHaveCount(0);
    await expect(card).toHaveAttribute("data-slot", "card");
    const email = page.getByLabel("Email address", { exact: true });
    const password = page.getByLabel("Password", { exact: true });
    await expect(email).toHaveAttribute("data-slot", "input");
    await expect(email).toHaveCSS("height", "44px");
    await expect(password).toHaveAttribute("type", "password");
    await expect(password).toHaveCSS("font-family", /^"?Instrument Sans/);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `qa/evidence/auth-design/${screenshot}.jpg`,
      animations: "disabled",
    });
  }
  await page.goto("/auth/sign-in");
  const password = page.getByLabel("Password", { exact: true });
  await password.fill("Disposable UI value");
  const show = page.getByRole("button", { name: "Show password", exact: true });
  await show.focus();
  await page.keyboard.press("Enter");
  await expect(password).toHaveAttribute("type", "text");
  await expect(password).toHaveValue("Disposable UI value");
  await expect(
    page.getByRole("button", { name: "Hide password", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Enter");
  await expect(password).toHaveAttribute("type", "password");
  await page.getByRole("link", { name: "Sign up", exact: true }).click();
  await expect(page).toHaveURL(/\/auth\/sign-up$/);
  await expect(page.getByLabel("Name", { exact: true })).toBeVisible();
  await expect(
    page.getByLabel("Confirm password", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/auth\/sign-in$/);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await expect(
    page.getByRole("heading", {
      name: "Sign in to ApplyStraight",
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.locator(".app-auth")).toHaveCSS("max-width", "none");
  const wide = await page.locator(".auth-card").boundingBox();
  expect(Math.abs(wide!.x + wide!.width / 2 - 960)).toBeLessThan(1);
  await page.screenshot({
    path: "qa/evidence/auth-design/sign-in-1920.jpg",
    animations: "disabled",
  });
  await page
    .getByRole("link", { name: "Forgot your password?", exact: true })
    .click();
  await expect(page).toHaveURL(/\/auth\/forgot-password$/);
  expect(errors).toEqual([]);
});
