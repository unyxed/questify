// @vitest-environment jsdom
import type { domain } from "@questify/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { TestList } from "./test-list";

afterEach(cleanup);

function report(over: Partial<domain.TestReport> = {}): domain.TestReport {
  return {
    status: "failed",
    tests: [
      {
        id: "t::test_adds",
        name: "test_adds",
        outcome: "failed",
        message: "expected [1, 2] got [1]",
        durationMs: 3,
        visibility: "visible",
      },
      {
        id: "t::test_ok",
        name: "test_ok",
        outcome: "passed",
        message: "",
        durationMs: 1,
        visibility: "visible",
      },
      {
        id: "h::test_secret_name",
        name: "test_secret_name",
        outcome: "failed",
        message: "SECRET assertion detail",
        durationMs: 2,
        visibility: "hidden",
      },
    ],
    stdoutTail: "pytest said SECRET source line",
    stderrTail: "",
    durationMs: 10,
    truncated: false,
    ...over,
  };
}

describe("TestList", () => {
  it("shows each visible test by name with an icon-and-word outcome, never color alone", () => {
    render(<TestList report={report()} kind="run" />);
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows[0]?.textContent).toContain("failed");
    expect(rows[0]?.textContent).toContain("test_adds");
    expect(rows[1]?.textContent).toContain("passed");
    expect(rows[0]?.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("summarises the run and shows the first failure message", () => {
    render(<TestList report={report()} kind="run" />);
    expect(screen.getByRole("status").textContent).toBe("2 of 3 tests failed");
    expect(screen.getByText("First failure: test_adds")).toBeTruthy();
    expect(screen.getByText("expected [1, 2] got [1]")).toBeTruthy();
  });

  it("names hidden tests only as 'hidden test N' and never shows their name or message", () => {
    const { container } = render(<TestList report={report()} kind="submit" />);
    expect(screen.getByText("hidden test 1")).toBeTruthy();
    expect(container.textContent).not.toContain("test_secret_name");
    expect(container.textContent).not.toContain("SECRET");
  });

  it("when a hidden test is the first failure, shows a generic message", () => {
    const only = report({ tests: report().tests.slice(1) });
    render(<TestList report={only} kind="submit" />);
    expect(screen.getByText("First failure: hidden test 1")).toBeTruthy();
    expect(screen.getByText(/A hidden test failed/)).toBeTruthy();
  });

  it("shows the output tail on a run, collapsed, and hides it on a submit with hidden tests", () => {
    const { container, rerender } = render(<TestList report={report()} kind="run" />);
    expect(container.querySelector("details")?.textContent).toContain("pytest said");
    rerender(<TestList report={report()} kind="submit" />);
    expect(container.querySelector("details")).toBeNull();
    expect(container.textContent).not.toContain("pytest said");
    expect(screen.getByText(/Output is not shown for a submit/)).toBeTruthy();
  });

  it("explains a run that produced nothing", () => {
    render(<TestList report={report({ status: "crashed", tests: [] })} kind="run" />);
    expect(screen.getByRole("status").textContent).toBe("The tests could not finish");
    expect(screen.getByText("No tests ran.")).toBeTruthy();
  });

  it("says when long output was cut, and congratulates a clean pass", () => {
    const passed = report({
      status: "passed",
      truncated: true,
      tests: report()
        .tests.slice(1, 2)
        .map((t) => ({ ...t })),
    });
    render(<TestList report={passed} kind="run" />);
    expect(screen.getByRole("status").textContent).toBe("All 1 tests passed (long output was cut)");
  });

  it("cascades test rows with progressive delays and allows clicking to skip immediately", () => {
    const { container } = render(
      <TestList report={report()} kind="run" cascade={true} reduceMotion={false} />,
    );
    const list = container.querySelector(".test-list");
    expect(list?.getAttribute("data-cascading")).toBe("true");
    expect(list?.getAttribute("data-skipped")).toBe("false");

    const rows = screen.getAllByRole("listitem");
    expect(rows[0]?.getAttribute("style")).toContain("--cascade-delay: 0ms");
    expect(rows[1]?.getAttribute("style")).toContain("--cascade-delay: 40ms");
    expect(rows[2]?.getAttribute("style")).toContain("--cascade-delay: 80ms");

    // Click to skip!
    expect(list).toBeTruthy();
    if (list) fireEvent.click(list);
    expect(list?.getAttribute("data-cascading")).toBe("false");
    expect(list?.getAttribute("data-skipped")).toBe("true");
  });

  it("skips cascade immediately when reduceMotion is true", () => {
    const { container } = render(<TestList report={report()} kind="run" reduceMotion={true} />);
    const list = container.querySelector(".test-list");
    expect(list?.getAttribute("data-cascading")).toBe("false");
    expect(list?.getAttribute("data-skipped")).toBe("true");
  });
});
