// @vitest-environment jsdom
import { app, testing } from "@questify/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createScheduler } from "../../motion";
import { LibraryController } from "../../screens/library/library-controller";
import { ShellProvider, type ShellServices } from "../../shell/context";
import { PetStore } from "../../shell/pet-store";
import { known } from "../../shell/registry";
import { ToastStore } from "../../shell/toast-store";
import { shippedDefaults } from "../../userspace/defaults";
import { CompanionPanel } from "./companion-panel";

afterEach(cleanup);

function createMockServices(): ShellServices {
  const toasts = new ToastStore();
  const sample = testing.sampleCourseFiles();
  const courseRepo = testing.createInMemoryCourseRepo(sample);
  const library = new app.CourseLibrary({ repo: courseRepo });
  const libraryController = new LibraryController(library, Promise.resolve(), () => []);
  const shell = new app.ShellConfig({
    userSpace: testing.createInMemoryUserSpace(),
    defaults: shippedDefaults,
    known,
  });
  const clock = { now: () => new Date("2026-11-15T22:00:00Z") };
  const logger = testing.createRecordingLogger();
  const progress = new app.Progress({
    log: new app.EventLog({ store: testing.createInMemoryEventStore(), clock, logger }),
    clock,
    dayOf: () => "2026-11-15",
    logger,
  });
  const scheduler = createScheduler();
  const petStore = new PetStore({ scheduler });

  return {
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
}

describe("CompanionPanel", () => {
  it("renders Nyx name, role, speech text, and triggers poke on click", () => {
    const services = createMockServices();
    let poked = false;

    render(
      <ShellProvider services={services}>
        <CompanionPanel
          onPoke={() => {
            poked = true;
          }}
        />
      </ShellProvider>,
    );

    expect(screen.getByText("Nyx")).toBeTruthy();
    expect(screen.getByText(/Companion/)).toBeTruthy();
    expect(screen.getAllByText(/Nyx/i).length).toBeGreaterThan(0);

    const panel = screen.getByRole("button", { name: /Nyx companion/i });
    fireEvent.click(panel);

    expect(poked).toBe(true);
    // Pet reacts to poke with happy state
    expect(services.petStore.state.state).toBe("happy");
  });
});
