import { describe, expect, it } from "vitest";
import { resolveReduceMotion } from "./use-reduce-motion";

describe("resolveReduceMotion", () => {
  it("follows the operating system when the setting is system", () => {
    expect(resolveReduceMotion("system", true)).toBe(true);
    expect(resolveReduceMotion("system", false)).toBe(false);
  });
  it("lets the setting win over the operating system", () => {
    expect(resolveReduceMotion("on", false)).toBe(true);
    expect(resolveReduceMotion("off", true)).toBe(false);
  });
});
