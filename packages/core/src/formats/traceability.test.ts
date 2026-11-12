import { describe, expect, it } from "vitest";
import { parseTraceabilityFile } from "./traceability";

const base = `
format_version = 1

[[behaviors]]
id = "B1"
text = "Returns a new list."
source = "python-docs: 5.1 More on Lists"
tests = ["test_returns_list", "test_other_values"]
`;

describe("parseTraceabilityFile", () => {
  it("accepts the documented example shape", () => {
    const r = parseTraceabilityFile(base);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.behaviors[0]).toMatchObject({
        id: "B1",
        tests: ["test_returns_list", "test_other_values"],
      });
    }
  });

  it("accepts a file with no behaviors (the validator decides if that is enough)", () => {
    expect(parseTraceabilityFile("format_version = 1").ok).toBe(true);
  });

  it.each([
    ["a behavior without tests", base.replace(/tests = .*\n/, ""), "behaviors.0.tests"],
    [
      "a behavior with an empty test list",
      base.replace(/tests = .*\n/, "tests = []\n"),
      "behaviors.0.tests",
    ],
    ["a behavior without text", base.replace(/text = .*\n/, ""), "behaviors.0.text"],
    ["a behavior without a source", base.replace(/source = .*\n/, ""), "behaviors.0.source"],
    [
      "a duplicate behavior id",
      `${base}\n[[behaviors]]\nid = "B1"\ntext = "x"\nsource = "s"\ntests = ["t"]\n`,
      "behaviors",
    ],
    [
      "format_version 2",
      base.replace("format_version = 1", "format_version = 2"),
      "format_version",
    ],
    ["an unknown key", base.replace('id = "B1"', 'id = "B1"\ncolour = "red"'), "colour"],
  ])("rejects %s", (_name, text, where) => {
    const r = parseTraceabilityFile(text);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join("\n")).toContain(where);
  });
});
