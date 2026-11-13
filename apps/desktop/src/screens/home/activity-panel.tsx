import { domain } from "@questify/core";
import { useMemo, useRef } from "react";
import { Heatmap } from "../../views/heatmap/heatmap";
import { weekStartFor } from "../../views/heatmap/heatmap-layout";
import { useFitWeeks } from "../../views/heatmap/use-fit-weeks";

const NO_REST_DAYS: readonly string[] = [];

/**
 * The activity heatmap on Home: as many weeks as fit the window (8 to 52), recomputed from the
 * progress projection, so it is identical after a restart.
 */
export function ActivityPanel(props: {
  activity: ReadonlyMap<string, number>;
  today: string;
  /** Days a rest-day freeze bridged; shown as a distinct dim marker. */
  restDays?: readonly string[];
}) {
  const { activity, today, restDays = NO_REST_DAYS } = props;
  const ref = useRef<HTMLDivElement>(null);
  const weeks = useFitWeeks(ref);
  const model = useMemo(
    () =>
      domain.buildHeatmap({
        activity,
        today,
        weeks,
        weekStart: weekStartFor(),
        restDays: new Set(restDays),
      }),
    [activity, today, weeks, restDays],
  );
  return (
    <section className="home-activity" aria-label="Activity">
      <h2>Activity</h2>
      <div ref={ref} className="home-activity-grid">
        <Heatmap model={model} />
      </div>
      <p className="home-muted">
        {model.total === 0
          ? "No lessons completed yet in this period."
          : `${String(model.total)} ${model.total === 1 ? "lesson" : "lessons"} on ${String(model.activeDays)} ${model.activeDays === 1 ? "day" : "days"} in the last ${String(model.weeks.length)} weeks`}
      </p>
    </section>
  );
}
