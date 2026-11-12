import { describe, expect, it } from "vitest";
import { CORE_PACKAGE, app, domain, formats, ports } from "./index";

describe("@questify/core entry point", () => {
  it("exposes the layer namespaces", () => {
    expect(CORE_PACKAGE).toBe("@questify/core");
    for (const ns of [domain, formats, ports, app]) {
      expect(ns).toBeDefined();
    }
  });
});
