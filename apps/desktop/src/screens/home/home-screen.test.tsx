// @vitest-environment jsdom
import { app, domain, testing, type ports } from "@questify/core";
import { act, cleanup, configure, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ShellProvider, type ShellServices } from "../../shell/context";
import { LibraryController } from "../library/library-controller";
import { HomeScreen } from "./home-screen";

configure({ asyncUtilTimeout: 5000 });
afterEach(cleanup);

const GROW: app.LessonProgressRef = {
  courseId: "demo",
  lessonId: "grow",
  courseVersion: "0.1.0",
  baseXp: 20,
};
const PASS: domain.TestReport = {
  status: "passed",
  tests: [],
  stdoutTail: "",
  stderrTail: "",
  durationMs: 1,
  truncated: false,
};

function makeProgress(
  store: ports.EventStore,
  clock = testing.createFixedClock("2026-11-13T10:00:00.000Z"),
) {
  const logger = testing.createRecordingLogger();
  return new app.Progress({
    log: new app.EventLog({ store, clock, logger }),
    clock,
    dayOf: domain.makeDayOf(() => 0),
    logger,
  });
}

function mount(
  progress: app.Progress,
  options: { files?: Record<string, string>; active?: boolean } = {},
) {
  const repo = testing.createInMemoryCourseRepo(options.files ?? testing.sampleCourseFiles());
  const controller = new LibraryController(
    new app.CourseLibrary({ repo }),
    Promise.resolve(),
    () => [],
  );
  // Home reads only the progress service from the shell services.
  const services = { progress } as unknown as ShellServices;
  const onContinue = vi.fn();
  const onLibrary = vi.fn();
  render(
    <ShellProvider services={services}>
      <HomeScreen
        controller={controller}
        active={options.active ?? true}
        onContinue={onContinue}
        onLibrary={onLibrary}
      />
    </ShellProvider>,
  );
  return { onContinue, onLibrary };
}

describe("HomeScreen", () => {
  it("a fresh start shows level 1, no streak and the first quest", async () => {
    mount(makeProgress(testing.createInMemoryEventStore()));
    expect(await screen.findByText("Lesson grow")).toBeTruthy();
    expect(screen.getByText("Lv 1")).toBeTruthy();
    expect(screen.getByText("0 XP")).toBeTruthy();
    expect(screen.getByText("0 days")).toBeTruthy();
    expect(screen.getByText("Start your next quest")).toBeTruthy();
  });

  it("Enter continues to the next quest", async () => {
    const { onContinue } = mount(makeProgress(testing.createInMemoryEventStore()));
    await screen.findByText("Lesson grow");
    fireEvent.keyDown(document.body, { key: "Enter" });
    expect(onContinue).toHaveBeenCalledWith("demo", "01-grow");
  });

  it("does not react to Enter while it is not the visible screen", async () => {
    const { onContinue } = mount(makeProgress(testing.createInMemoryEventStore()), {
      active: false,
    });
    await screen.findByText("Lesson grow");
    fireEvent.keyDown(document.body, { key: "Enter" });
    expect(onContinue).not.toHaveBeenCalled();
  });

  it("shows XP, level and streak after a lesson is completed, and moves on to the next quest", async () => {
    const progress = makeProgress(testing.createInMemoryEventStore());
    mount(progress);
    await screen.findByText("Lesson grow");
    await act(async () => {
      await progress.recordRun(GROW, "submit", PASS);
    });
    expect(await screen.findByText("24 XP")).toBeTruthy();
    expect(screen.getByText("1 day")).toBeTruthy();
    expect(await screen.findByText("Lesson shrink")).toBeTruthy();
  });

  it("shows the very same numbers after a restart (a new Progress reading the same log)", async () => {
    const store = testing.createInMemoryEventStore();
    const before = makeProgress(store);
    await before.recordRun(GROW, "submit", PASS);
    await before.recordRun({ ...GROW, lessonId: "shrink" }, "submit", PASS);

    const restarted = makeProgress(store);
    await restarted.load();
    mount(restarted);
    expect(await screen.findByText("48 XP")).toBeTruthy();
    expect(screen.getByText("Lv 1")).toBeTruthy();
    expect(screen.getByText("1 day")).toBeTruthy();
    expect(screen.getByText("No quest waiting")).toBeTruthy();
  });

  it("offers to continue a lesson that is already started", async () => {
    const progress = makeProgress(testing.createInMemoryEventStore());
    await progress.lessonOpened({ ...GROW, lessonId: "shrink" });
    mount(progress);
    expect(await screen.findByText("Lesson shrink")).toBeTruthy();
    expect(screen.getByText("Continue", { selector: "h2" })).toBeTruthy();
  });

  it("with no courses it says so and offers the library", async () => {
    const { onLibrary } = mount(makeProgress(testing.createInMemoryEventStore()), { files: {} });
    expect(await screen.findByText(/Add a course/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Open the Library/ }));
    expect(onLibrary).toHaveBeenCalled();
  });

  it("a single missed day is a rest day: the streak holds, one of two rest days is used, the heatmap marks it", async () => {
    const clock = testing.createFixedClock("2026-11-09T10:00:00.000Z");
    const store = testing.createInMemoryEventStore();
    const progress = makeProgress(store, clock);
    await progress.recordRun(GROW, "submit", PASS); // Mon 9th
    clock.set("2026-11-11T10:00:00.000Z"); // Wed 11th: the 10th was missed
    await progress.recordRun({ ...GROW, lessonId: "shrink" }, "submit", PASS);
    mount(progress);
    expect(await screen.findByText("2 days")).toBeTruthy(); // 9th and 11th, the 10th bridged
    expect(screen.getByText("1 of 2 left")).toBeTruthy();
    expect(document.querySelectorAll('[data-rest="true"]')).toHaveLength(1);
  });
});
