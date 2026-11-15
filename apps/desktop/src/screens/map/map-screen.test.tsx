// @vitest-environment jsdom
import { app, domain, testing } from "@questify/core";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createScheduler } from "../../motion";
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
    scheduler: createScheduler({ request: () => 1, cancel: () => undefined }),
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

    // Switch view with Tab
    fireEvent.keyDown(window, { key: "Tab" });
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
});
