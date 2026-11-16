// @vitest-environment jsdom
import { app, domain, testing } from "@questify/core";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createScheduler } from "../../motion";
import { PetStore } from "../../shell/pet-store";
import { ShellProvider, type ShellServices } from "../../shell/context";
import { known } from "../../shell/registry";
import { ToastStore } from "../../shell/toast-store";
import type { WindowControls } from "../../shell/window-controls";
import { shippedDefaults } from "../../userspace/defaults";
import { LibraryController } from "../library/library-controller";
import { MapScreen } from "./map-screen";

afterEach(cleanup);

const noWindow: WindowControls = {
  minimize: () => Promise.resolve(),
  toggleMaximize: () => Promise.resolve(),
  close: () => Promise.resolve(),
  isMaximized: () => Promise.resolve(false),
  onMaximizedChange: () => Promise.resolve(() => undefined),
};

function setupTestEnvironment() {
  const sample = testing.sampleCourseFiles();
  const repo = testing.createInMemoryCourseRepo(sample);
  const library = new app.CourseLibrary({ repo });
  const controller = new LibraryController(library, Promise.resolve(), () => []);
  const workspace = testing.createInMemoryWorkspace(repo);
  const runner = testing.createScriptedTestRunner(() => ({ junitXml: "" }));
  const opener = testing.createRecordingOpener();
  const lessonSession = new app.LessonSession({ repo, workspace, runner, opener });
  const space = testing.createInMemoryUserSpace();
  const shell = new app.ShellConfig({ userSpace: space, defaults: shippedDefaults, known });
  const toasts = new ToastStore();
  const clock = testing.createFixedClock("2026-11-20T12:00:00.000Z");
  const logger = testing.createRecordingLogger();
  const store = testing.createInMemoryEventStore();
  const progress = new app.Progress({
    log: new app.EventLog({ store, clock, logger }),
    clock,
    dayOf: domain.makeDayOf(() => 0),
    logger,
  });
  const hintService = new app.HintService(progress);
  const appConfig = new app.AppConfig({
    store: testing.createInMemoryConfigStore(),
    defaultText: 'format_version = 1\n[logging]\nlevel = "info"\n',
  });
  const diagnostics = {
    checkProvider: () => Promise.resolve({ available: true }),
    readRecentLogs: () => Promise.resolve([]),
    openFolder: () => Promise.resolve(),
  };

  const scheduler = createScheduler({ request: () => 1, cancel: () => undefined });
  const petStore = new PetStore({ scheduler });

  const services: ShellServices = {
    shell,
    libraryController: controller,
    windowControls: noWindow,
    toasts,
    lessonSession,
    progress,
    hintService,
    appConfig,
    diagnostics,
    scheduler,
    petStore,
  };

  return { services, progress };
}

describe("MapScreen (M6.3)", () => {
  it("renders roadmap header with title, goal, and progress stats", async () => {
    const { services, progress } = setupTestEnvironment();
    await progress.load();

    render(
      <ShellProvider services={services}>
        <MapScreen />
      </ShellProvider>,
    );

    expect(screen.getByRole("heading", { name: "GPU engineer" })).toBeDefined();
    expect(screen.getByText("Write and profile fast GPU kernels")).toBeDefined();
    expect(screen.getByText("0%")).toBeDefined();
    expect(screen.getByText(/complete •/i)).toBeDefined();
  });

  it("toggles between Canvas and Accessible List view", async () => {
    const { services, progress } = setupTestEnvironment();
    await progress.load();

    render(
      <ShellProvider services={services}>
        <MapScreen />
      </ShellProvider>,
    );

    // Initial view is canvas
    expect(screen.getByLabelText("Interactive roadmap canvas")).toBeDefined();

    // Click toggle to switch to List view
    const toggleBtn = screen.getByRole("button", { name: /Switch to list view/i });
    fireEvent.click(toggleBtn);

    // Now in list view
    expect(screen.getByRole("region", { name: "Roadmap nodes list" })).toBeDefined();
    expect(screen.getByText("C++ basics")).toBeDefined();
    expect(screen.getByText("Memory model")).toBeDefined();

    // Toggle back to canvas view
    const canvasToggleBtn = screen.getByRole("button", { name: /Switch to canvas view/i });
    fireEvent.click(canvasToggleBtn);
    expect(screen.getByLabelText("Interactive roadmap canvas")).toBeDefined();
  });

  it("selects node and calls onOpenCourse when Open button is clicked in list view", async () => {
    const { services, progress } = setupTestEnvironment();
    await progress.load();
    const openCourseSpy = vi.fn();

    render(
      <ShellProvider services={services}>
        <MapScreen onOpenCourse={openCourseSpy} />
      </ShellProvider>,
    );

    // Switch to list view
    fireEvent.click(screen.getByRole("button", { name: /Switch to list view/i }));

    // Click C++ basics node item
    const cppItem = screen.getByText("C++ basics").closest("li");
    expect(cppItem).not.toBeNull();
    if (!cppItem) return;
    fireEvent.click(cppItem);
    expect(cppItem.classList.contains("selected")).toBe(true);

    // Click open button
    const openBtn = within(cppItem).getByRole("button", { name: "Open" });
    fireEvent.click(openBtn);
    expect(openCourseSpy).toHaveBeenCalledWith("cpp-basics");
  });

  it("handles keyboard navigation across nodes", async () => {
    const { services, progress } = setupTestEnvironment();
    await progress.load();

    render(
      <ShellProvider services={services}>
        <MapScreen />
      </ShellProvider>,
    );

    // ArrowRight navigates to dependent
    fireEvent.keyDown(window, { key: "ArrowRight" });

    // Focus next available with 'f'
    fireEvent.keyDown(window, { key: "f" });

    // Tab outside the screen must stay the keyboard's focus key...
    fireEvent.keyDown(window, { key: "Tab" });
    expect(screen.queryByRole("region", { name: "Roadmap nodes list" })).toBeNull();

    // ...and switch the view only when something inside this screen has focus.
    fireEvent.keyDown(screen.getByRole("button", { name: /Next/ }), { key: "Tab" });
    expect(screen.getByRole("region", { name: "Roadmap nodes list" })).toBeDefined();
  });

  it("zooms in, out, and resets zoom via toolbar buttons", async () => {
    const { services, progress } = setupTestEnvironment();
    await progress.load();

    render(
      <ShellProvider services={services}>
        <MapScreen />
      </ShellProvider>,
    );

    const zoomInBtn = screen.getByRole("button", { name: "Zoom in" });
    const zoomOutBtn = screen.getByRole("button", { name: "Zoom out" });
    const resetZoomBtn = screen.getByRole("button", { name: "Reset zoom" });

    fireEvent.click(zoomInBtn);
    fireEvent.click(zoomOutBtn);
    fireEvent.click(resetZoomBtn);
  });

  it("completing a lesson changes its node from available to done with a pulse (M6.4)", async () => {
    vi.useFakeTimers();
    const { services, progress } = setupTestEnvironment();
    await progress.load();

    const testRoadmap: domain.RoadmapGraph = {
      format_version: 1,
      id: "lesson-chain",
      title: "Lesson Chain Roadmap",
      goal: "Demonstrate completion pulse",
      nodes: [
        {
          id: "intro-lesson",
          title: "Introduction Lesson",
          kind: "lesson",
          ref: "demo-course/01-intro",
          requires: [],
          hours: 2,
        },
        {
          id: "adv-lesson",
          title: "Advanced Lesson",
          kind: "lesson",
          ref: "demo-course/02-advanced",
          requires: ["intro-lesson"],
          hours: 4,
        },
      ],
    };

    render(
      <ShellProvider services={services}>
        <MapScreen roadmap={testRoadmap} />
      </ShellProvider>,
    );

    // Switch to accessible list view
    fireEvent.click(screen.getByRole("button", { name: /Switch to list view/i }));

    const introItem = screen.getByText("Introduction Lesson").closest("li");
    const advItem = screen.getByText("Advanced Lesson").closest("li");
    expect(introItem).not.toBeNull();
    expect(advItem).not.toBeNull();
    if (!introItem || !advItem) return;

    // Initially intro is available, adv is locked
    expect(introItem.dataset.state).toBe("available");
    expect(introItem.dataset.pulsing).toBe("false");
    expect(advItem.dataset.state).toBe("locked");
    expect(within(advItem).getByRole("button", { name: "Open" })).toHaveProperty("disabled", true);

    // Complete intro lesson
    const passingReport: domain.TestReport = {
      status: "passed",
      tests: [],
      stdoutTail: "",
      stderrTail: "",
      durationMs: 1,
      truncated: false,
    };

    await act(async () => {
      await progress.recordRun(
        {
          courseId: "demo-course",
          lessonId: "01-intro",
          courseVersion: "1.0.0",
          baseXp: 50,
        },
        "submit",
        passingReport,
      );
    });

    // Intro node is now done with a pulse!
    expect(introItem.dataset.state).toBe("done");
    expect(introItem.dataset.pulsing).toBe("true");
    expect(introItem.classList.contains("pulsing")).toBe(true);
    expect(within(introItem).getByRole("button", { name: "Review" })).toBeDefined();

    // Dependent advanced lesson is unlocked!
    expect(advItem.dataset.state).toBe("available");
    expect(within(advItem).getByRole("button", { name: "Open" })).toHaveProperty("disabled", false);

    // Advance timers past pulse duration (1000ms)
    act(() => {
      vi.advanceTimersByTime(1100);
    });

    // Pulse is cleared, node remains done
    expect(introItem.dataset.pulsing).toBe("false");
    expect(introItem.classList.contains("pulsing")).toBe(false);
    expect(introItem.dataset.state).toBe("done");

    vi.useRealTimers();
  });

  it("marks a milestone node with 'm' key toggling progress and triggering pulse (M6.4)", async () => {
    vi.useFakeTimers();
    const { services, progress } = setupTestEnvironment();
    await progress.load();

    const milestoneRoadmap: domain.RoadmapGraph = {
      format_version: 1,
      id: "milestone-map",
      title: "Milestone Roadmap",
      goal: "Demonstrate manual milestone marking",
      nodes: [
        {
          id: "m1",
          title: "First Project Milestone",
          kind: "milestone",
          requires: [],
        },
        {
          id: "m2",
          title: "Second Milestone",
          kind: "milestone",
          requires: ["m1"],
        },
      ],
    };

    render(
      <ShellProvider services={services}>
        <MapScreen roadmap={milestoneRoadmap} />
      </ShellProvider>,
    );

    // Switch to list view
    fireEvent.click(screen.getByRole("button", { name: /Switch to list view/i }));

    const m1Item = screen.getByText("First Project Milestone").closest("li");
    const m2Item = screen.getByText("Second Milestone").closest("li");
    expect(m1Item).not.toBeNull();
    expect(m2Item).not.toBeNull();
    if (!m1Item || !m2Item) return;

    expect(m1Item.dataset.state).toBe("available");
    expect(m2Item.dataset.state).toBe("locked");

    // Select m1 item
    fireEvent.click(m1Item);

    // Press 'm' to mark as started (in_progress)
    act(() => {
      fireEvent.keyDown(window, { key: "m" });
    });
    expect(m1Item.dataset.state).toBe("in_progress");
    expect(m2Item.dataset.state).toBe("locked");

    // Press 'm' again to mark as done
    act(() => {
      fireEvent.keyDown(window, { key: "m" });
    });
    expect(m1Item.dataset.state).toBe("done");
    expect(m1Item.dataset.pulsing).toBe("true");

    // Dependent milestone m2 unlocks
    expect(m2Item.dataset.state).toBe("available");

    // Advance timer past pulse
    act(() => {
      vi.advanceTimersByTime(1100);
    });
    expect(m1Item.dataset.pulsing).toBe("false");
    expect(m1Item.dataset.state).toBe("done");

    vi.useRealTimers();
  });

  it("completing all lessons of a course transitions course node from available to done with pulse (M6.4)", async () => {
    vi.useFakeTimers();
    const { services, progress } = setupTestEnvironment();
    await progress.load();

    const courseMap: domain.RoadmapGraph = {
      format_version: 1,
      id: "course-chain",
      title: "Course Chain",
      goal: "Demonstrate course completion binding",
      nodes: [
        {
          id: "cpp-basics-node",
          title: "C++ Basics Course",
          kind: "course",
          ref: "cpp-basics",
          requires: [],
        },
        {
          id: "memory-node",
          title: "Memory Model Course",
          kind: "course",
          ref: "cpp-memory",
          requires: ["cpp-basics-node"],
        },
      ],
    };

    render(
      <ShellProvider services={services}>
        <MapScreen roadmap={courseMap} />
      </ShellProvider>,
    );

    // Switch to list view
    fireEvent.click(screen.getByRole("button", { name: /Switch to list view/i }));

    const cppItem = screen.getByText("C++ Basics Course").closest("li");
    const memItem = screen.getByText("Memory Model Course").closest("li");
    expect(cppItem).not.toBeNull();
    expect(memItem).not.toBeNull();
    if (!cppItem || !memItem) return;

    expect(cppItem.dataset.state).toBe("available");
    expect(memItem.dataset.state).toBe("locked");

    const passingReport: domain.TestReport = {
      status: "passed",
      tests: [],
      stdoutTail: "",
      stderrTail: "",
      durationMs: 1,
      truncated: false,
    };

    // Complete the lesson of cpp-basics
    await act(async () => {
      await progress.recordRun(
        {
          courseId: "cpp-basics",
          lessonId: "01-types",
          courseVersion: "1.0.0",
          baseXp: 40,
        },
        "submit",
        passingReport,
      );
    });

    // Course node is now done with a pulse!
    expect(cppItem.dataset.state).toBe("done");
    expect(cppItem.dataset.pulsing).toBe("true");

    // Memory model course is now unlocked!
    expect(memItem.dataset.state).toBe("available");

    // Advance timer past pulse
    act(() => {
      vi.advanceTimersByTime(1100);
    });
    expect(cppItem.dataset.pulsing).toBe("false");
    expect(cppItem.dataset.state).toBe("done");

    vi.useRealTimers();
  });
});
