import type { domain } from "@questify/core";
import { formatDay } from "./heatmap-layout";
import "./heatmap.css";

function describe(day: domain.HeatmapDay): string {
  const when = day.isToday ? `${formatDay(day.day)} (today)` : formatDay(day.day);
  if (day.isRest) return `${when} · rest day (streak kept)`;
  if (day.count === 0) return `${when} · no lessons`;
  return `${when} · ${String(day.count)} ${day.count === 1 ? "lesson" : "lessons"}`;
}

/**
 * The activity grid: one column per week, one cell per day, five intensity levels from the theme's
 * `--heat-0` to `--heat-4`. Each cell has its count in a tooltip, and the whole grid has a text
 * summary, so meaning never depends on color alone.
 */
export function Heatmap({ model }: { model: domain.HeatmapModel }) {
  const summary =
    model.total === 0
      ? `No lessons completed in the last ${String(model.weeks.length)} weeks`
      : `${String(model.total)} ${model.total === 1 ? "lesson" : "lessons"} completed on ${String(model.activeDays)} ${model.activeDays === 1 ? "day" : "days"} in the last ${String(model.weeks.length)} weeks`;
  return (
    <div className="heatmap" role="img" aria-label={summary} data-weeks={model.weeks.length}>
      {model.weeks.flatMap((week, w) =>
        week.map((cell, r) =>
          cell === null ? (
            <span
              key={`${String(w)}-${String(r)}`}
              className="heat-cell heat-empty"
              aria-hidden="true"
            />
          ) : (
            <span
              key={cell.day}
              className="heat-cell"
              data-level={cell.intensity}
              data-rest={cell.isRest ? "true" : undefined}
              data-today={cell.isToday ? "true" : undefined}
              title={describe(cell)}
            />
          ),
        ),
      )}
    </div>
  );
}
