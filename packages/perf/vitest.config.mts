import { defineConfig } from "vitest/config";

// Performance tests run one at a time on purpose: parallel files would skew each other's timings.
export default defineConfig({
  test: { include: ["src/**/*.perf.ts"], fileParallelism: false, testTimeout: 120_000 },
});
