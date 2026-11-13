import { domain } from "@questify/core";
import { describe, expect, it } from "vitest";
import { medianMs, report } from "./budget";

/** Five years of days with a completion on most of them: a heavy but realistic history. */
function fiveYears(): Map<domain.Day, number> {
  const end = domain.dayNumber("2026-11-13");
  const activity = new Map<domain.Day, number>();
  for (let n = end - 5 * 365; n <= end; n++) {
    if (n % 7 !== 0) activity.set(domain.dayFromNumber(n), (n % 5) + 1);
  }
  return activity;
}

/**
 * Building the grid happens whenever progress or the window width changes. The budget row in
 * spec/performance.md is "5 years of days renders < 16 ms per frame"; the model must be a small
 * part of that, so it gets its own budget (drawing the cells is checked in the running app).
 */
describe("heatmap model", () => {
  it("lays out five years (260 weeks, 1820 cells) in about a millisecond", async () => {
    const activity = fiveYears();
    let cells = 0;
    const ms = await medianMs(() => {
      const model = domain.buildHeatmap({ activity, today: "2026-11-13", weeks: 260 });
      cells = model.weeks.flat().filter((d) => d !== null).length;
    }, 15);
    expect(cells).toBeGreaterThan(1800);
    expect(ms).toBeLessThan(report("build a 5-year heatmap", ms, 2));
  });

  it("scales linearly with the number of weeks (10x weeks costs well under 30x)", async () => {
    const activity = fiveYears();
    const time = (weeks: number) =>
      medianMs(() => domain.buildHeatmap({ activity, today: "2026-11-13", weeks }), 15);
    const small = await time(26);
    const large = await time(260);
    const ratio = large / Math.max(small, 0.01);
    process.stdout.write(`[perf] heatmap scaling 26 -> 260 weeks: x${ratio.toFixed(1)}\n`);
    expect(ratio).toBeLessThan(30);
  });
});
