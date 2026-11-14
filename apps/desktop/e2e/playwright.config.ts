import { defineConfig } from "@playwright/test";
import { runId } from "./support/registry";

runId();

// Real-WebView e2e (ADR 0017): one app at a time, Windows only for now.
export default defineConfig({
  testDir: ".",
  testMatch: "**/*.e2e.ts",
  globalTeardown: "./global-teardown.ts",
  workers: 1,
  fullyParallel: false,
  retries: 0,
  // A launch failure is environmental; do not repeat it for every test.
  maxFailures: process.env["CI"] ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  outputDir: "../test-results",
});
