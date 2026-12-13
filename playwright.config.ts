import { defineConfig, devices } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { testOrigin } from "./tests/qa-env";

// Shared only with the isolated test server and test workers; never exposed over HTTP.
process.env.DIRECTAPPLY_TEST_DB_PASSWORD ??= randomBytes(32).toString("hex");

export default defineConfig({
  testDir: "./tests",
  workers: 1,
  timeout: 120000,
  use: { baseURL: testOrigin, trace: "off" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "npm run dev -- --test",
    url: `${testOrigin}/api/auth/ok`,
    reuseExistingServer: false,
    timeout: 120000,
  },
});
