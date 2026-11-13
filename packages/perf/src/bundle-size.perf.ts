import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { report } from "./budget";

const DIST = path.join(import.meta.dirname, "..", "..", "..", "apps", "desktop", "dist", "assets");

/**
 * Start-up cost is mostly the JavaScript the webview must parse. Baseline (2026-11-13, after
 * M2.4): one 1.20 MB chunk, 384 kB gzip. Budgets sit ~25% above that; when a screen is added
 * the fix is code-splitting (dynamic import), not a bigger budget. Needs `pnpm --filter
 * @questify/desktop build` first; `pnpm perf` does that.
 */
const JS_RAW_BUDGET = 1_500_000;
const JS_GZIP_BUDGET = 480_000;
const CSS_RAW_BUDGET = 40_000;

function totals(ext: string): { raw: number; gzip: number } {
  let raw = 0;
  let gzip = 0;
  for (const f of readdirSync(DIST).filter((n) => n.endsWith(ext))) {
    const buf = readFileSync(path.join(DIST, f));
    raw += buf.length;
    gzip += gzipSync(buf).length;
  }
  return { raw, gzip };
}

describe("desktop bundle size", () => {
  it("has been built", () => {
    expect(existsSync(DIST), "run `pnpm --filter @questify/desktop build` first").toBe(true);
  });

  it("keeps JavaScript within budget", () => {
    const js = totals(".js");
    report("bundle js raw", js.raw, JS_RAW_BUDGET, "bytes");
    report("bundle js gzip", js.gzip, JS_GZIP_BUDGET, "bytes");
    expect(js.raw).toBeLessThan(JS_RAW_BUDGET);
    expect(js.gzip).toBeLessThan(JS_GZIP_BUDGET);
  });

  it("keeps CSS within budget", () => {
    const css = totals(".css");
    report("bundle css raw", css.raw, CSS_RAW_BUDGET, "bytes");
    expect(css.raw).toBeLessThan(CSS_RAW_BUDGET);
  });
});
