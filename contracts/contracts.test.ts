/**
 * Import-contract tests. The rules live in /.dependency-cruiser.cjs. Each fixture under
 * contracts/fixtures is a tiny repo with ONE deliberate violation; the rule must fire.
 * The real source tree must be clean. Fixtures are paths relative to their own root, so the
 * same path-based rules apply as in the real repo.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cruise, type ICruiseOptions } from "dependency-cruiser";
import extractDepcruiseOptions from "dependency-cruiser/config-utl/extract-depcruise-options";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixturesRoot = path.join(repoRoot, "contracts", "fixtures");
const configFile = path.join(repoRoot, ".dependency-cruiser.cjs");

/** Top-level folders of a fixture (apps, packages) that actually exist. */
function entriesOf(baseDir: string): string[] {
  return ["packages", "apps"].filter((d) => existsSync(path.join(baseDir, d)));
}

async function violations(baseDir: string, entries: string[]): Promise<string[]> {
  const options: ICruiseOptions = { ...(await extractDepcruiseOptions(configFile)) };
  // fixtures have no tsconfig, and fixture paths must not be excluded by the real-tree rules
  delete options.tsConfig;
  delete options.exclude;
  const result = await cruise(entries, { ...options, baseDir, validate: true });
  const out = result.output;
  if (typeof out === "string") throw new Error("expected structured cruise output");
  return out.summary.violations.map((v) => v.rule.name);
}

const rules = [
  "no-circular",
  "core-not-to-apps",
  "core-no-node-builtins",
  "core-allowed-npm-only",
  "core-domain-imports-nothing",
  "core-ports-only-domain",
  "core-formats-only-domain",
  "consumers-use-core-public-api",
  "desktop-not-to-cli",
  "cli-not-to-apps",
  "tauri-only-in-adapters",
  "adapters-only-from-bootstrap",
  "src-not-to-dev-dependencies",
  "not-to-test-files",
] as const;

describe("import contracts", () => {
  it("accepts the real source tree", async () => {
    expect(await violations(repoRoot, ["packages", "apps"])).toEqual([]);
  });

  it("accepts a fixture that follows every rule", async () => {
    const clean = path.join(fixturesRoot, "clean");
    expect(await violations(clean, entriesOf(clean))).toEqual([]);
  });

  it.each(rules)("rejects a violation of %s", async (rule) => {
    const dir = path.join(fixturesRoot, rule);
    const found = await violations(dir, entriesOf(dir));
    expect(found).toContain(rule);
  });
});
