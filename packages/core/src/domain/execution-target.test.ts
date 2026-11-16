import { describe, expect, it } from "vitest";
import { resolveTarget } from "./execution-target";

describe("resolveTarget", () => {
  it("the lesson target wins", () => {
    expect(resolveTarget("linux", "host")).toBe("linux");
    expect(resolveTarget("host", "linux")).toBe("host");
  });

  it("the course default is used when the lesson names none", () => {
    expect(resolveTarget(undefined, "linux")).toBe("linux");
    expect(resolveTarget(undefined, "host")).toBe("host");
  });

  it("the default is host", () => {
    expect(resolveTarget(undefined, undefined)).toBe("host");
  });
});
