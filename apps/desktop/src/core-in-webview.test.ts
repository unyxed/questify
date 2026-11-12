import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * The app window is a webview: it has no Node globals. Core and everything it imports must load
 * and work without `Buffer`. A dependency that touches it while loading blanks the whole app, and
 * ordinary tests cannot see that because Node always has `Buffer`. (This happened once, with
 * `fast-xml-validator`, found only by starting the real app.)
 *
 * Keep this the only test in its file: it must be the first thing in its worker to load core, so
 * module initialisation really runs without `Buffer`.
 */
describe("core in a webview (no Node globals)", () => {
  const saved = Reflect.get(globalThis, "Buffer") as unknown;
  beforeAll(() => {
    Reflect.deleteProperty(globalThis, "Buffer");
  });
  afterAll(() => {
    Reflect.set(globalThis, "Buffer", saved);
  });

  it("loads, and parses a JUnit report", async () => {
    expect("Buffer" in globalThis).toBe(false);
    const core = await import("@questify/core");
    const parsed = core.formats.parseJunit(
      '<testsuite><testcase classname="t" name="a"><failure message="no"/></testcase></testsuite>',
    );
    expect(parsed.ok && parsed.cases[0]?.outcome).toBe("failed");
    expect(core.formats.parseJunit("<testsuite><testcase></testsuite>").ok).toBe(false);
  });
});
