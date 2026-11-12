import { describe, expect, it } from "vitest";
import { parseJunit } from "./junit";

const pytest = `<?xml version="1.0" encoding="utf-8"?>
<testsuites name="pytest tests"><testsuite name="pytest" errors="0" failures="1" tests="3">
<testcase classname="tests.test_grow" name="test_adds" time="0.002"></testcase>
<testcase classname="tests.test_grow" name="test_new_list" time="0.010">
<failure message="assert [1] is not [1, 2]">def test_new_list():
&gt;       assert grow([1], 2) == [1, 2]
E       AssertionError</failure></testcase>
<testcase classname="tests.test_grow" name="test_gpu" time="0"><skipped type="pytest.skip" message="no GPU">skipped</skipped></testcase>
</testsuite></testsuites>`;

describe("parseJunit", () => {
  it("reads a pytest report", () => {
    const r = parseJunit(pytest);
    if (!r.ok) throw new Error(r.error);
    expect(r.cases.map((c) => [c.name, c.outcome])).toEqual([
      ["test_adds", "passed"],
      ["test_new_list", "failed"],
      ["test_gpu", "skipped"],
    ]);
    expect(r.cases[0]?.durationMs).toBe(2);
    expect(r.cases[1]?.message).toContain("assert [1] is not [1, 2]");
    expect(r.cases[1]?.message).toContain("> ");
    expect(r.cases[2]?.message).toBe("no GPU\nskipped");
  });

  it("accepts a bare testsuite root and nested suites", () => {
    const r = parseJunit(
      `<testsuite name="a"><testsuite name="b"><testcase name="x"/></testsuite><testcase name="y"/></testsuite>`,
    );
    expect(r.ok && r.cases.map((c) => c.name).sort()).toEqual(["x", "y"]);
  });

  it("reads ctest and nextest shapes (self-closing failure, file attribute)", () => {
    const r = parseJunit(
      `<testsuite><testcase classname="c" name="t1" file="tests/a.cpp"><failure/></testcase>` +
        `<testcase name="t2"><error message="boom"/></testcase></testsuite>`,
    );
    if (!r.ok) throw new Error(r.error);
    expect(r.cases.map((c) => c.outcome)).toEqual(["failed", "error"]);
    expect(r.cases[0]?.file).toBe("tests/a.cpp");
    expect(r.cases[1]?.message).toBe("boom");
  });

  it("reads CDATA and entities, and keeps numeric-looking names as text", () => {
    const r = parseJunit(
      `<testsuite><testcase name="0012 &amp; more"><failure><![CDATA[a < b && c]]></failure></testcase></testsuite>`,
    );
    if (!r.ok) throw new Error(r.error);
    expect(r.cases[0]?.name).toBe("0012 & more");
    expect(r.cases[0]?.message).toBe("a < b && c");
  });

  it("caps long messages and says so", () => {
    const r = parseJunit(
      `<testsuite><testcase name="t"><failure>${"x".repeat(5000)}</failure></testcase></testsuite>`,
    );
    if (!r.ok) throw new Error(r.error);
    expect(r.cases[0]?.message).toHaveLength(2000);
    expect(r.truncated).toBe(true);
  });

  it("treats a bad or missing time as 0", () => {
    const r = parseJunit(
      `<testsuite><testcase name="t" time="abc"/><testcase name="u" time="-1"/></testsuite>`,
    );
    expect(r.ok && r.cases.map((c) => c.durationMs)).toEqual([0, 0]);
  });

  it("reports malformed XML and foreign roots instead of throwing", () => {
    expect(parseJunit("<testsuite><testcase></testsuite>").ok).toBe(false);
    expect(parseJunit("").ok).toBe(false);
    expect(parseJunit("not xml").ok).toBe(false);
    expect(parseJunit("<html><body/></html>").ok).toBe(false);
  });

  it("returns an empty list for a suite with no tests", () => {
    expect(parseJunit(`<testsuite name="empty"></testsuite>`)).toEqual({
      ok: true,
      cases: [],
      truncated: false,
    });
  });
});
