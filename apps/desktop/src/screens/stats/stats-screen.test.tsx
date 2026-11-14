// @vitest-environment jsdom
import { app, domain, testing, type ports } from "@questify/core";
import { cleanup, configure, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ShellProvider, type ShellServices } from "../../shell/context";
import { LibraryController } from "../library/library-controller";
import { StatsScreen } from "./stats-screen";

configure({ asyncUtilTimeout: 5000 });
afterEach(cleanup);

const { completed, hint, opened, revealed, submitted } = testing.progressEvents;

/** Writes domain events into a store as the app would have recorded them. */
async function seed(store: ports.EventStore, events: readonly domain.ProgressEvent[]) {
  for (const e of events) {
    const payload =
      e.type === "TestRunFinished"
        ? { ...e.payload, failedCount: 0 }
        : e.type === "LessonCompleted"
          ? { ...e.payload, courseVersion: "0.1.0" }
          : e.type === "HintRequested"
            ? { ...e.payload, tier: 1 }
            : e.payload;
    await store.append({ at: e.at, type: e.type, schemaVersion: 1, payload });
  }
}

/** The same history as core's stats test: 54 XP, 3 of 4 lessons done, streak 2, hardest = demo/grow. */
const history: domain.ProgressEvent[] = [
  opened("2026-11-10T09:00:00.000Z", "grow", "demo"),
  submitted("2026-11-10T09:05:00.000Z", "grow", "failed", "demo"),
  submitted("2026-11-10T09:10:00.000Z", "grow", "failed", "demo"),
  hint("2026-11-10T09:12:00.000Z", "grow", 10, "demo"),
  submitted("2026-11-10T09:20:00.000Z", "grow", "passed", "demo"),
  completed("2026-11-10T09:20:00.001Z", "grow", 30, "demo"),
  opened("2026-11-10T10:00:00.000Z", "shrink", "demo"),
  submitted("2026-11-10T10:05:00.000Z", "shrink", "failed", "demo"),
  submitted("2026-11-11T09:00:00.000Z", "grow", "passed", "other"),
  completed("2026-11-11T09:00:00.001Z", "grow", 24, "other"),
  revealed("2026-11-11T10:00:00.000Z", "shrink", "other"),
  completed("2026-11-11T10:01:00.000Z", "shrink", 0, "other"),
];

function twoCourses(): testing.Files {
  const out: testing.Files = { ...testing.sampleCourseFiles() };
  for (const [key, text] of Object.entries(testing.sampleCourseFiles())) {
    out[key.replace(/^demo\//, "other/")] = key.endsWith("/course.toml")
      ? text.replace('id = "demo"', 'id = "other"').replace('title = "Demo"', 'title = "Other"')
      : text;
  }
  return out;
}

async function mount(
  options: {
    events?: readonly domain.ProgressEvent[];
    files?: testing.Files;
    ready?: Promise<void>;
  } = {},
) {
  const store = testing.createInMemoryEventStore();
  await seed(store, options.events ?? history);
  const clock = testing.createFixedClock("2026-11-11T12:00:00.000Z");
  const logger = testing.createRecordingLogger();
  const progress = new app.Progress({
    log: new app.EventLog({ store, clock, logger }),
    clock,
    dayOf: domain.makeDayOf(() => 0),
    logger,
  });
  await progress.load();
  const repo = testing.createInMemoryCourseRepo(options.files ?? twoCourses());
  const controller = new LibraryController(
    new app.CourseLibrary({ repo }),
    options.ready ?? Promise.resolve(),
    () => [],
  );
  const onOpenLesson = vi.fn();
  render(
    <ShellProvider services={{ progress } as unknown as ShellServices}>
      <StatsScreen controller={controller} onOpenLesson={onOpenLesson} />
    </ShellProvider>,
  );
  return { onOpenLesson };
}

const card = (label: string) => screen.getByText(label).closest(".stat-card") as HTMLElement;

describe("StatsScreen", () => {
  it("shows the totals that were worked out by hand", async () => {
    await mount();
    await screen.findByText("Demo");
    expect(within(card("Level")).getByText("Lv 1")).toBeTruthy();
    expect(within(card("Level")).getByText("54 XP")).toBeTruthy();
    expect(within(card("Lessons completed")).getByText("3")).toBeTruthy();
    expect(within(card("Lessons completed")).getByText("of 4 in the library")).toBeTruthy();
    expect(within(card("Streak")).getByText("2 days")).toBeTruthy();
    expect(within(card("Streak")).getByText("best 2 · 2 rest days left")).toBeTruthy();
    expect(within(card("Active days")).getByText("2")).toBeTruthy();
    expect(within(card("Submits")).getByText("5")).toBeTruthy();
    expect(within(card("Submits")).getByText("3 failed before a pass")).toBeTruthy();
    expect(within(card("Hints used")).getByText("1")).toBeTruthy();
    expect(within(card("Hints used")).getByText("1 solutions revealed")).toBeTruthy();
  });

  it("while the library is still being read it never shows a wrong library count", async () => {
    await mount({ ready: new Promise<void>(() => undefined) });
    const lessons = card("Lessons completed");
    expect(within(lessons).getByText("3")).toBeTruthy();
    expect(within(lessons).getByText("reading the library…")).toBeTruthy();
    expect(screen.queryByText(/in the library/)).toBeNull();
    expect(screen.getByText("Reading the library…")).toBeTruthy();
  });

  it("shows each course with its progress bar", async () => {
    await mount();
    const demo = await screen.findByRole("progressbar", { name: "Demo progress" });
    expect(demo.getAttribute("aria-valuenow")).toBe("50");
    expect(
      screen.getByRole("progressbar", { name: "Other progress" }).getAttribute("aria-valuenow"),
    ).toBe("100");
    expect(screen.getByText("1 of 2 lessons · 30 XP")).toBeTruthy();
    expect(screen.getByText("2 of 2 lessons · 24 XP")).toBeTruthy();
  });

  it("lists the hardest lessons in order, with the reasons, and opens one on click", async () => {
    const { onOpenLesson } = await mount();
    const rows = await screen.findAllByRole("button", { name: /Lesson/ });
    expect(rows.map((r) => r.querySelector(".course-row-title")?.textContent)).toEqual([
      "Lesson grow",
      "Lesson shrink",
      "Lesson shrink",
    ]);
    expect(
      within(rows[0] as HTMLElement).getByText("Demo · 2 failed submits, 1 hint"),
    ).toBeTruthy();
    expect(within(rows[1] as HTMLElement).getByText("Other · solution revealed")).toBeTruthy();
    expect(within(rows[2] as HTMLElement).getByText("Demo · 1 failed submit")).toBeTruthy();
    fireEvent.click(rows[0] as HTMLElement);
    expect(onOpenLesson).toHaveBeenCalledWith("demo", "01-grow");
  });

  it("an empty history is zeros and a friendly note, not an error", async () => {
    await mount({ events: [] });
    expect(await screen.findByText("Nothing has been hard yet.")).toBeTruthy();
    expect(within(card("Lessons completed")).getByText("0")).toBeTruthy();
    expect(within(card("Streak")).getByText("0 days")).toBeTruthy();
  });

  it("with no courses it says so", async () => {
    await mount({ files: {} });
    expect(await screen.findByText(/No courses yet/)).toBeTruthy();
  });
});
