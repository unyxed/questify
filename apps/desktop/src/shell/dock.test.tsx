// @vitest-environment jsdom
import { app, domain, testing } from "@questify/core";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PetStore } from "./pet-store";
import { createScheduler } from "../motion";
import { LibraryController } from "../screens/library/library-controller";
import { shippedDefaults } from "../userspace/defaults";
import { ShellProvider, type ShellServices } from "./context";
import { Dock } from "./dock";
import { known } from "./registry";
import { ToastStore } from "./toast-store";
import type { WindowControls } from "./window-controls";

afterEach(cleanup);

const noWindow: WindowControls = {
  minimize: () => Promise.resolve(),
  toggleMaximize: () => Promise.resolve(),
  close: () => Promise.resolve(),
  isMaximized: () => Promise.resolve(false),
  onMaximizedChange: () => Promise.resolve(() => undefined),
};

function setupTestEnvironment() {
  const toasts = new ToastStore();
  const logger = {
    info: () => undefined,
    warn: () => undefined,
    error: () => undefined,
    debug: () => undefined,
  };
  const sample = testing.sampleCourseFiles();
  const courseRepo = testing.createInMemoryCourseRepo(sample);
  const library = new app.CourseLibrary({ repo: courseRepo });
  const controller = new LibraryController(library, Promise.resolve(), () => []);
  const shell = new app.ShellConfig({
    userSpace: testing.createInMemoryUserSpace(),
    defaults: shippedDefaults,
    known,
  });
  const lessonSession = new app.LessonSession({
    repo: courseRepo,
    workspace: testing.createInMemoryWorkspace(courseRepo),
    runner: testing.createScriptedTestRunner(() => ({ junitXml: "" })),
    opener: testing.createRecordingOpener(),
  });
  const clock = { now: () => new Date("2026-03-30T10:00:00Z") };
  const progress = new app.Progress({
    log: new app.EventLog({ store: testing.createInMemoryEventStore(), clock, logger }),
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
  const petStore = new PetStore({ scheduler, rng: () => 0 });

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

  return { services, petStore, shell };
}

describe("Dock and PetWidget (M7.3)", () => {
  it("renders pet companion in dock and reacts to poke clicks", async () => {
    const { services, petStore, shell } = setupTestEnvironment();
    await shell.start("dark");

    render(
      <ShellProvider services={services}>
        <Dock />
      </ShellProvider>,
    );

    const petButton = screen.getByRole("button", { name: /companion pet/i });
    expect(petButton).not.toBeNull();

    // Initially no speech bubble
    expect(screen.queryByRole("status")).toBeNull();

    // Poke the pet by clicking it
    act(() => {
      fireEvent.click(petButton);
    });

    // Pet should display cheerful speech bubble
    const speech = screen.getByRole("status");
    expect(speech).not.toBeNull();
    expect(speech.textContent).toContain("Test passed!");
    expect(petStore.state.state).toBe("happy");
  });

  it("celebrates on passing submit and renders speech bubble", async () => {
    const { services, petStore, shell } = setupTestEnvironment();
    await shell.start("dark");

    render(
      <ShellProvider services={services}>
        <Dock />
      </ShellProvider>,
    );

    // Dispatch passing submit event
    act(() => {
      petStore.dispatch({
        type: "run_finished",
        kind: "submit",
        outcome: "passed",
      });
    });

    expect(petStore.state.state).toBe("celebrate");
    expect(petStore.state.particles).toBe(true);

    const speech = screen.getByRole("status");
    expect(speech).not.toBeNull();
    expect(speech.textContent).toContain("Quest complete!");
  });
});
