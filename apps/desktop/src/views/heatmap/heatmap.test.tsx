// @vitest-environment jsdom
import { domain } from "@questify/core";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Heatmap } from "./heatmap";

afterEach(cleanup);

const model = (weeks: number, extra: Partial<domain.HeatmapInput> = {}) =>
  domain.buildHeatmap({
    activity: new Map([
      ["2026-11-13", 1],
      ["2026-11-12", 3],
      ["2026-11-10", 5],
    ]),
    today: "2026-11-13",
    weeks,
    weekStart: 1,
    ...extra,
  });

const cells = (container: HTMLElement) => [
  ...container.querySelectorAll<HTMLElement>(".heat-cell:not(.heat-empty)"),
];

describe("Heatmap", () => {
  it("draws one cell per day up to today, and leaves the rest of the week empty", () => {
    const { container } = render(<Heatmap model={model(2)} />);
    // two weeks: 7 days of the first week + Mon..Fri of the second
    expect(cells(container)).toHaveLength(7 + 5);
    expect(container.querySelectorAll(".heat-empty")).toHaveLength(2);
  });

  it("gives each cell its intensity level from the count", () => {
    const { container } = render(<Heatmap model={model(1)} />);
    const byDay = (label: string) =>
      cells(container).find((c) => c.getAttribute("title")?.includes(label));
    expect(byDay("10")?.dataset["level"]).toBe("4"); // 5 lessons
    expect(byDay("12")?.dataset["level"]).toBe("3"); // 3 lessons
    expect(byDay("11")?.dataset["level"]).toBe("0");
  });

  it("marks today and puts the count in each cell's tooltip", () => {
    const { container } = render(<Heatmap model={model(1)} />);
    const today = container.querySelector<HTMLElement>('[data-today="true"]');
    expect(today?.getAttribute("title")).toContain("1 lesson");
    expect(container.querySelectorAll('[data-today="true"]')).toHaveLength(1);
  });

  it("summarizes the grid in text so meaning does not depend on color", () => {
    render(<Heatmap model={model(2)} />);
    expect(
      screen.getByRole("img", { name: "9 lessons completed on 3 days in the last 2 weeks" }),
    ).toBeTruthy();
  });

  it("says so when nothing has been completed", () => {
    render(<Heatmap model={model(3, { activity: new Map() })} />);
    expect(
      screen.getByRole("img", { name: /No lessons completed in the last 3 weeks/ }),
    ).toBeTruthy();
  });

  it("shows a rest day as a distinct marker with its own tooltip", () => {
    const { container } = render(
      <Heatmap model={model(1, { restDays: new Set(["2026-11-11"]) })} />,
    );
    const rest = container.querySelector<HTMLElement>('[data-rest="true"]');
    expect(rest?.getAttribute("title")).toContain("rest day");
  });
});
