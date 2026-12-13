import { expect, type Locator } from "@playwright/test";

export async function selectOption(control: Locator, value: string) {
  await expect(control).toHaveRole("combobox");
  await control.click();
  // The value is source identity; labels may be repeated or localized.
  const item = control
    .page()
    .locator('[data-slot="select-item"]')
    .filter({ visible: true });
  const values = await item.evaluateAll((items) =>
    items.map((item) => item.getAttribute("data-value")),
  );
  const index = values.indexOf(value);
  expect(
    index,
    `Dropdown contains option value ${JSON.stringify(value)}`,
  ).toBeGreaterThanOrEqual(0);
  // Focus and select through the supported keyboard interaction. Item-aligned
  // menus can move during automatic pointer scrolling near a mobile viewport edge.
  await item.nth(index).focus();
  await control.page().keyboard.press("Enter");
  await expect(control).toHaveAttribute("data-value", value);
  await expect(control.page().getByRole("listbox")).toHaveCount(0);
}
