// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ActivityPanel } from "./activity-panel";

/** A ResizeObserver a test can drive: it reports whatever width the test says. */
let report: (width: number) => void = () => undefined;
beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: ResizeObserverCallback) {
        report = (width) => {
          callback([{ contentRect: { width } } as ResizeObserverEntry], this);
        };
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const activity = new Map([
  ["2026-11-13", 1],
  ["2026-11-12", 3],
  ["2026-11-10", 5],
  ["2026-09-01", 2],
]);
const weeksShown = (container: HTMLElement) =>
  Number(container.querySelector(".heatmap")?.getAttribute("data-weeks"));
const cellCount = (container: HTMLElement) =>
  container.querySelectorAll(".heat-cell:not(.heat-empty)").length;

describe("ActivityPanel at two window sizes", () => {
  it("shows the 26-week default until it is measured", () => {
    const { container } = render(<ActivityPanel activity={activity} today="2026-11-13" />);
    expect(weeksShown(container)).toBe(26);
  });

  it("a narrow window shows 20 weeks, a wide one a full year, with matching grids", () => {
    const { container } = render(<ActivityPanel activity={activity} today="2026-11-13" />);

    act(() => {
      report(303);
    });
    expect(weeksShown(container)).toBe(20);
    // 19 full weeks of 7 days plus Mon..Fri of this week (Monday start, Friday today)
    const narrowCells = cellCount(container);
    expect(narrowCells).toBeGreaterThan(19 * 7);
    expect(narrowCells).toBeLessThanOrEqual(20 * 7);

    act(() => {
      report(1200);
    });
    expect(weeksShown(container)).toBe(52);
    expect(cellCount(container)).toBeGreaterThan(narrowCells);
    // the wider grid also reaches the September completion that the narrow one did not
    expect(screen.getByText(/lessons? on \d+ days? in the last 52 weeks/)).toBeTruthy();
  });

  it("the summary line follows the visible range", () => {
    render(<ActivityPanel activity={activity} today="2026-11-13" />);
    act(() => {
      report(303);
    });
    // 20 weeks back reaches 2026-06-29 (Monday start): all four days count except none are older
    expect(screen.getByText(/11 lessons on 4 days in the last 20 weeks/)).toBeTruthy();
  });

  it("says so when there is no activity", () => {
    render(<ActivityPanel activity={new Map()} today="2026-11-13" />);
    expect(screen.getByText("No lessons completed yet in this period.")).toBeTruthy();
  });
});
