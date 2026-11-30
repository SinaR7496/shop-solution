import "dotenv/config";
import { randomBytes } from "node:crypto";
import { defineConfig } from "@playwright/test";
import { crmTestDatabase } from "./scripts/reset-crm.mjs";

// This suite never reuses a running app or the normal development database.
const database = crmTestDatabase(
  process.env.CRM_TEST_DATABASE_URL,
  process.env.DATABASE_URL ?? "postgresql://shop:shop@localhost:5432/shop",
);
const baseURL = "http://127.0.0.1:3110";

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "crm-support.spec.ts",
  workers: 1,
  fullyParallel: false,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  outputDir: "test-results/crm",
  use: {
    baseURL,
    headless: true,
    viewport: { width: 1280, height: 900 },
    video: "on",
    // Native sign-up/sign-in request bodies contain generated credentials.
    // Keep recordings/screenshots of the UI, but do not persist request traces.
    trace: "off",
  },
  webServer: {
    command: "./node_modules/.bin/next start --hostname 127.0.0.1 --port 3110",
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      DATABASE_URL: database,
      BETTER_AUTH_URL: baseURL,
      BETTER_AUTH_SECRET: randomBytes(32).toString("base64url"),
      CRM_STOREFRONT_API_URL: "http://127.0.0.1:3111",
    },
  },
});
