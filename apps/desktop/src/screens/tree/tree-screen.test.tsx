// @vitest-environment jsdom
import { app, domain, testing } from "@questify/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createScheduler } from "../../motion";
import { ShellProvider, type ShellServices } from "../../shell/context";
import { PetStore } from "../../shell/pet-store";
import { known } from "../../shell/registry";
import { ToastStore } from "../../shell/toast-store";
import { shippedDefaults } from "../../userspace/defaults";
import { LibraryController } from "../library/library-controller";
import { TreeScreen } from "./tree-screen";

afterEach(cleanup);

function createMockEnvironment(
  completedLessons: Array<{ courseId: string; lessonId: string; awardXp: number }> = [],
) {
  const sample = testing.sampleCourseFiles();
  const repo = testing.createInMemoryCourseRepo(sample);
  const library = new app.CourseLibrary({ repo });
  const libraryController = new LibraryController(library, Promise.resolve(), () => []);

  const clock = testing.createFixedClock("2026-11-20T12:00:00.000Z");
  const logger = testing.createRecordingLogger();
  const store = testing.createInMemoryEventStore();

  const progress = new app.Progress({
    log: new app.EventLog({ store, clock, logger }),
    clock,
    dayOf: domain.makeDayOf(() => 0),
    logger,
  });

  const space = testing.createInMemoryUserSpace();
  const shell = new app.ShellConfig({ userSpace: space, defaults: shippedDefaults, known });
  const toasts = new ToastStore();
  const scheduler = createScheduler({ request: () => 1, cancel: () => undefined });
  const petStore = new PetStore({ scheduler });

  const services: ShellServices = {
    shell,
    libraryController,
    windowControls: {
      minimize: () => Promise.resolve(),
      toggleMaximize: () => Promise.resolve(),
      close: () => Promise.resolve(),
      isMaximized: () => Promise.resolve(false),
      onMaximizedChange: () => Promise.resolve(() => undefined),
    },
    toasts,
    lessonSession: {} as unknown as app.LessonSession,
    progress,
    hintService: new app.HintService(progress),
    appConfig: {} as unknown as app.AppConfig,
    diagnostics: {} as unknown as ShellServices["diagnostics"],
    scheduler,
    petStore,
  };

  // Build fake loaded course with skills
  const fakeCourse = {
    folder: "demo",
    course: {
      id: "demo",
      title: "Demo Algorithms",
      version: "0.1.0",
      summary: "Description",
    },
    skills: {
      format_version: 1,
      skills: [
        {
          id: "demo.one",
          title: "Foundations",
          domain: "demo",
          parents: [],
          description: "Basic programming foundations",
          target_xp: 60,
        },
        {
          id: "demo.two",
          title: "Advanced Structures",
          domain: "demo",
          parents: ["demo.one"],
          description: "Complex hierarchical trees",
          target_xp: 90,
        },
      ],
    },
    lessons: [
      {
        folder: "01-grow",
        lesson: {
          id: "grow",
          title: "Grow Lesson",
          skills: [
            { id: "demo.one", share: 0.6 },
            { id: "demo.two", share: 0.4 },
          ],
        },
        readme: null,
        files: { starter: [], solution: [], tests: [], testsHidden: [], broken: [] },
        hasTraceability: false,
        traceability: null,
        problems: [],
      },
    ],
    problems: [],
  } as unknown as app.LoadedCourse;

  // If completed lessons provided, set snapshot state
  if (completedLessons.length > 0) {
    const lessonsMap = new Map();
    for (const c of completedLessons) {
      lessonsMap.set(`${c.courseId}::${c.lessonId}`, {
        status: "completed",
        attempts: 1,
        failedSubmits: 0,
        xpAwarded: c.awardXp,
        hintsUsed: 0,
        revealed: false,
        unlockedTiers: [],
        deliveredHints: [],
      });
    }
    const cachedSnapshot = {
      xp: 100,
      level: 2,
      levelFloorXp: 100,
      nextLevelXp: 300,
      streak: { current: 1, longest: 1, lastActiveDay: null, restDays: [], freezesLeft: 2 },
      lessons: lessonsMap,
      activity: new Map(),
      hintPenalties: new Map(),
      ignored: { future: 0, invalidTime: 0 },
    };
    Object.defineProperty(progress, "snapshot", {
      get: () => cachedSnapshot,
    });
  }

  return { services, fakeCourse };
}

describe("SkillTreeScreen (M9.2, M9.3)", () => {
  it("shows the search box only where it filters, in list view", () => {
    const { services, fakeCourse } = createMockEnvironment();

    render(
      <ShellProvider services={services}>
        <TreeScreen courses={[fakeCourse]} />
      </ShellProvider>,
    );

    expect(screen.getByRole("heading", { name: "Skill Tree" })).toBeDefined();
    expect(screen.getByText(/Unlocked/i)).toBeDefined();
    // The canvas has no filter, so it must not offer a box that does nothing.
    expect(screen.queryByPlaceholderText("Filter skills...")).toBeNull();
    expect(
      screen.getByRole("application", { name: "Interactive skill tree canvas" }),
    ).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "List view" }));
    expect(screen.getByPlaceholderText("Filter skills...")).toBeDefined();
  });

  it("switches to list view and filters skills by search query", () => {
    const { services, fakeCourse } = createMockEnvironment();

    render(
      <ShellProvider services={services}>
        <TreeScreen courses={[fakeCourse]} />
      </ShellProvider>,
    );

    // Click list view button
    const listBtn = screen.getByRole("button", { name: "List view" });
    fireEvent.click(listBtn);

    // List view should be visible
    expect(screen.getByRole("region", { name: "Skill Tree List" })).toBeDefined();
    expect(screen.getByText("Foundations")).toBeDefined();
    expect(screen.getByText("Advanced Structures")).toBeDefined();

    // Type in search query
    const searchInput = screen.getByPlaceholderText("Filter skills...");
    fireEvent.change(searchInput, { target: { value: "Advanced" } });

    expect(screen.getByText("Advanced Structures")).toBeDefined();
    expect(screen.queryByText("Foundations")).toBeNull();
  });

  it("selects a skill and shows details pane with next best quest", () => {
    const { services, fakeCourse } = createMockEnvironment();
    const onOpenLesson = vi.fn();

    render(
      <ShellProvider services={services}>
        <TreeScreen courses={[fakeCourse]} onOpenLesson={onOpenLesson} />
      </ShellProvider>,
    );

    // Switch to list view to easily click node
    fireEvent.click(screen.getByRole("button", { name: "List view" }));

    // Click "Foundations" skill card
    const card = screen.getByRole("button", { name: /Foundations/i });
    fireEvent.click(card);

    // Details pane should appear
    expect(screen.getByRole("complementary", { name: "Skill details" })).toBeDefined();
    expect(screen.getByText("Basic programming foundations")).toBeDefined();
    expect(screen.getByText(/Contributing Quests/i)).toBeDefined();

    // Click "Continue Quest" button
    const questBtn = screen.getByRole("button", { name: /Continue Quest: grow/i });
    fireEvent.click(questBtn);
    expect(onOpenLesson).toHaveBeenCalledWith("demo", "grow");

    // Close details pane
    const closeBtn = screen.getByRole("button", { name: "Close details" });
    fireEvent.click(closeBtn);
    expect(screen.queryByRole("complementary", { name: "Skill details" })).toBeNull();
  });

  it("zoom in, zoom out, and reset zoom buttons work without crashing", () => {
    const { services, fakeCourse } = createMockEnvironment();

    render(
      <ShellProvider services={services}>
        <TreeScreen courses={[fakeCourse]} />
      </ShellProvider>,
    );

    const zoomIn = screen.getByRole("button", { name: "Zoom in" });
    const zoomOut = screen.getByRole("button", { name: "Zoom out" });
    const resetZoom = screen.getByRole("button", { name: "Reset zoom" });

    fireEvent.click(zoomIn);
    fireEvent.click(zoomOut);
    fireEvent.click(resetZoom);

    expect(
      screen.getByRole("application", { name: "Interactive skill tree canvas" }),
    ).toBeDefined();
  });

  it("clicking Next Quest header button opens next incomplete quest", () => {
    const { services, fakeCourse } = createMockEnvironment();
    const onOpenLesson = vi.fn();

    render(
      <ShellProvider services={services}>
        <TreeScreen courses={[fakeCourse]} onOpenLesson={onOpenLesson} />
      </ShellProvider>,
    );

    const nextBtn = screen.getByRole("button", { name: "Next Quest" });
    fireEvent.click(nextBtn);

    expect(onOpenLesson).toHaveBeenCalledWith("demo", "grow");
  });

  it("reflects completed lesson progress and unlocks child skill (M9.3)", () => {
    // 30 XP earned in grow -> demo.one earns 30 * 0.6 = 18 XP (18/60 = 30% -> novice!)
    // Reaching novice unlocks demo.two!
    const { services, fakeCourse } = createMockEnvironment([
      { courseId: "demo", lessonId: "grow", awardXp: 30 },
    ]);

    render(
      <ShellProvider services={services}>
        <TreeScreen courses={[fakeCourse]} />
      </ShellProvider>,
    );

    // Switch to list view to verify unlocked state
    fireEvent.click(screen.getByRole("button", { name: "List view" }));

    // Both skills are now unlocked (demo.two unlocked because parent demo.one reached Novice)
    expect(screen.getByText(/Unlocked/i)).toBeDefined();
    expect(screen.queryByText("Locked")).toBeNull();
  });
});
