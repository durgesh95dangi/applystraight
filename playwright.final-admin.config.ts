import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./qa/tests",
  workers: 1,
  timeout: 900000,
  expect: { timeout: 20000 },
  outputDir:
    ".local-checks/final-admin/playwright-" +
    (process.env.DIRECTAPPLY_FINAL_QA_RUN_ID ?? "single"),
  reporter: [
    ["list"],
    ["json", { outputFile: "qa/evidence/final-admin/browser-results.json" }],
  ],
  use: {
    baseURL: "http://127.0.0.1:5175",
    trace: "off",
    actionTimeout: 30000,
    navigationTimeout: 45000,
    screenshot: "off",
    ...devices["Desktop Chrome"],
  },
});
