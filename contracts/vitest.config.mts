import { defineConfig } from "vitest/config";

// Fixtures contain deliberately bad code (and a *.test.ts file); they are data, not tests.
export default defineConfig({
  test: { include: ["*.test.ts"], exclude: ["fixtures/**", "node_modules/**"] },
});
