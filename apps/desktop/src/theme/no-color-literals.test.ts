import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/** Design language: all colors come from tokens, never literals in component CSS (ADR 0015 too). */
const SRC = path.resolve(import.meta.dirname, "..");

function cssFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return cssFiles(full);
    return full.endsWith(".css") ? [full] : [];
  });
}

const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

const LITERALS: [string, RegExp][] = [
  ["hex color", /#[0-9a-fA-F]{3,8}\b/],
  ["rgb()/rgba()", /\brgba?\(/],
  ["hsl()/hsla()", /\bhsla?\(/],
  [
    "named color",
    // A color keyword as a value (after ":" or a space or comma), never as part of a property such as white-space.
    /[:\s,(](black|white|red|green|blue|gray|grey|yellow|orange|purple|pink|silver|navy|teal|maroon|olive|lime|aqua|fuchsia)(?![\w-])/,
  ],
];

describe("component CSS uses tokens only", () => {
  const files = cssFiles(SRC);

  it("finds the stylesheets", () => {
    expect(files.length).toBeGreaterThan(5);
  });

  for (const file of files) {
    it(`${path.relative(SRC, file).replaceAll("\\", "/")} has no color literals`, () => {
      const css = stripComments(readFileSync(file, "utf8"));
      for (const [label, pattern] of LITERALS) {
        expect(pattern.test(css), `${label} found`).toBe(false);
      }
    });
  }
});
