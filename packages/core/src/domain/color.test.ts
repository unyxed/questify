import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { contrastRatio, mixHex, normalizeHex } from "./color";
import { InvalidColorError } from "./errors";

const hexColor = fc
  .integer({ min: 0, max: 0xffffff })
  .map((n) => `#${n.toString(16).padStart(6, "0")}`);

describe("normalizeHex", () => {
  it("accepts #rgb and #rrggbb in any case and returns lowercase #rrggbb", () => {
    expect(normalizeHex("#FFF")).toBe("#ffffff");
    expect(normalizeHex("#0E0f12")).toBe("#0e0f12");
  });

  it.each(["red", "#12", "#gggggg", "0e0f12", "#12345678", ""])("rejects %j", (bad) => {
    expect(() => normalizeHex(bad)).toThrow(InvalidColorError);
  });
});

describe("contrastRatio", () => {
  it("is 21 for black on white and 1 for identical colors", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#336699", "#336699")).toBe(1);
  });

  it("matches a known WCAG value (#777777 on white is about 4.48)", () => {
    expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  });

  it("is symmetric and always within [1, 21]", () => {
    fc.assert(
      fc.property(hexColor, hexColor, (a, b) => {
        const r = contrastRatio(a, b);
        expect(r).toBeCloseTo(contrastRatio(b, a), 10);
        expect(r).toBeGreaterThanOrEqual(1);
        expect(r).toBeLessThanOrEqual(21 + 1e-9);
      }),
    );
  });
});

describe("mixHex", () => {
  it("returns the endpoints at t=0 and t=1", () => {
    expect(mixHex("#102030", "#ffffff", 0)).toBe("#102030");
    expect(mixHex("#102030", "#ffffff", 1)).toBe("#ffffff");
  });

  it("stays a valid color for any t in [0, 1]", () => {
    fc.assert(
      fc.property(hexColor, hexColor, fc.double({ min: 0, max: 1, noNaN: true }), (a, b, t) => {
        expect(() => normalizeHex(mixHex(a, b, t))).not.toThrow();
      }),
    );
  });
});
