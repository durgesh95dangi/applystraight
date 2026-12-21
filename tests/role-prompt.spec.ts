import { expect, test } from "@playwright/test";
import { noHorizontalOverflow } from "./code-auth";

// The home page's "Find jobs" buttons open /explore?pick=role: a visitor
// without a role is asked for one, so the job list can be made theirs.
test("Find jobs asks a new visitor for their role; Just browse closes it for the visit", async ({
  page,
}) => {
  await page.goto("/explore?pick=role");
  const dialog = page.getByRole("dialog", {
    name: "What job are you looking for?",
  });
  await expect(dialog).toBeVisible();
  expect(await noHorizontalOverflow(page)).toBe(true);
  await dialog.getByRole("button", { name: "Just browse" }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/explore$/);
  // Not asked again during this visit.
  await page.goto("/explore?pick=role");
  await page.waitForTimeout(1200);
  await expect(dialog).toBeHidden();
});

test("Choose my role opens the role question; plain /explore never asks", async ({
  page,
}) => {
  await page.goto("/explore");
  await page.waitForTimeout(1200);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goto("/explore?pick=role");
  await page.getByRole("button", { name: "Choose my role" }).click();
  await expect(page).toHaveURL(/\/onboarding\/role/);
});
