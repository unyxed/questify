import fc from "fast-check";
import { describe, it } from "vitest";

// Pipeline smoke test: proves fast-check runs under vitest. Real properties (XP monotonic,
// streak never negative, layout deterministic) arrive with the domain code in M3 and M6.
describe("property testing setup", () => {
  it("runs a property over generated inputs", () => {
    fc.assert(fc.property(fc.integer(), fc.integer(), (a, b) => a + b === b + a));
  });
});
