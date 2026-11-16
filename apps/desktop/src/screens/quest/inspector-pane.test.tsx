// @vitest-environment jsdom
import { app, domain, type ports, testing } from "@questify/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createScheduler } from "../../motion";
import { PetStore } from "../../shell/pet-store";
import { ShellProvider, type ShellServices } from "../../shell/context";
import { known } from "../../shell/registry";
import { ToastStore } from "../../shell/toast-store";
import type { WindowControls } from "../../shell/window-controls";
import { shippedDefaults } from "../../userspace/defaults";
import { LibraryController } from "../library/library-controller";
import { InspectorPane } from "./inspector-pane";

afterEach(cleanup);

const noWindow: WindowControls = {
  minimize: () => Promise.resolve(),
  toggleMaximize: () => Promise.resolve(),
  close: () => Promise.resolve(),
  isMaximized: () => Promise.resolve(false),
  onMaximizedChange: () => Promise.resolve(() => undefined),
};

function setupInspector(
  options: {
    initialXp?: number;
    kind?: "code" | "project";
    provider?: ports.AIProvider | null;
  } = {},
) {
  const sample = testing.sampleCourseFiles();
  if (options.kind === "project") {
    const key = "demo/lessons/01-grow/lesson.toml";
    const toml = sample[key] ?? "";
    sample[key] = toml.replace('kind = "code"', 'kind = "project"');
  }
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
  const hintService = new app.HintService(progress, options.provider);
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

  return {
    library,
    progress,
    hintService,
    services,
  };
}

describe("InspectorPane", () => {
  it("renders initial state with next tier and cost preview", async () => {
    const { library, progress, services } = setupInspector();
    await progress.load();
    const loadedLesson = await library.loadLesson("demo", "01-grow");
    const questRef: app.QuestRef = { course: "demo", lesson: loadedLesson };
    await services.lessonSession.open(questRef);

    render(
      <ShellProvider services={services}>
        <InspectorPane questRef={questRef} courseVersion="0.1.0" />
      </ShellProvider>,
    );

    expect(screen.getByRole("heading", { name: "Inspector" })).toBeDefined();
    expect(screen.getByText(/No hints unlocked yet/i)).toBeDefined();
    expect(screen.getByText(/Next: Tier 1/i)).toBeDefined();
    // At Level 1 (0 XP), penalty is 0 due to level floor
    expect(screen.getByText(/0 XP \(Free\)/i)).toBeDefined();
    expect(screen.getByText(/Protected by level floor/i)).toBeDefined();
  });

  it("unlocks hint when confirmed via modal and displays hint text", async () => {
    const { library, progress, services } = setupInspector();
    await progress.load();
    const loadedLesson = await library.loadLesson("demo", "01-grow");
    const questRef: app.QuestRef = { course: "demo", lesson: loadedLesson };
    await services.lessonSession.open(questRef);

    render(
      <ShellProvider services={services}>
        <InspectorPane questRef={questRef} courseVersion="0.1.0" />
      </ShellProvider>,
    );

    const unlockButton = screen.getByRole("button", { name: /Unlock Hint/i });
    fireEvent.click(unlockButton);

    // Modal opens
    expect(screen.getByRole("dialog")).toBeDefined();
    expect(screen.getByText(/Unlock Tier 1 Hint\?/i)).toBeDefined();

    const confirmButton = screen.getByRole("button", { name: /Unlock Hint Enter/i });
    fireEvent.click(confirmButton);

    // Unlocked hint text appears in list
    expect(await screen.findByText(/What happens to the original\?/i)).toBeDefined();
    expect(screen.getByText(/Tier 1: Nudge/i)).toBeDefined();
  });

  it("buys the hint once when Enter also clicks the focused confirm button", async () => {
    const { library, progress, services } = setupInspector();
    await progress.load();
    const loadedLesson = await library.loadLesson("demo", "01-grow");
    const questRef: app.QuestRef = { course: "demo", lesson: loadedLesson };
    await services.lessonSession.open(questRef);

    render(
      <ShellProvider services={services}>
        <InspectorPane questRef={questRef} courseVersion="0.1.0" />
      </ShellProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Unlock Hint/i }));
    const confirmButton = screen.getByRole("button", { name: /Unlock Hint Enter/i });
    confirmButton.focus();

    // A browser performs the focused button's activation as the default action of Enter, in the
    // same task: on keyup stages the keydown handler and the button both ask for one purchase.
    window.addEventListener(
      "keydown",
      () => {
        confirmButton.click();
      },
      { once: true },
    );
    fireEvent.keyDown(confirmButton, { key: "Enter" });

    expect(await screen.findByText(/Tier 1: Nudge/i)).toBeDefined();
    // One purchase, one toast: the second ask must not surface as "Could not unlock hint".
    expect(services.toasts.toasts).toHaveLength(1);
    expect(services.toasts.toasts[0]?.title).toBe("Hint Unlocked: Tier 1");
  });

  it("disables hints for project lessons", async () => {
    const { library, progress, services } = setupInspector({ kind: "project" });
    await progress.load();
    const loadedLesson = await library.loadLesson("demo", "01-grow");
    const questRef: app.QuestRef = { course: "demo", lesson: loadedLesson };
    await services.lessonSession.open(questRef);

    render(
      <ShellProvider services={services}>
        <InspectorPane questRef={questRef} courseVersion="0.1.0" />
      </ShellProvider>,
    );

    expect(screen.getByText(/Project lessons disable hints/i)).toBeDefined();
    expect(screen.queryByRole("button", { name: /Unlock Hint/i })).toBeNull();
  });

  it("reveals reference solution when confirmed", async () => {
    const { library, progress, services } = setupInspector();
    await progress.load();
    const loadedLesson = await library.loadLesson("demo", "01-grow");
    const questRef: app.QuestRef = { course: "demo", lesson: loadedLesson };
    await services.lessonSession.open(questRef);

    render(
      <ShellProvider services={services}>
        <InspectorPane questRef={questRef} courseVersion="0.1.0" />
      </ShellProvider>,
    );

    const revealButton = screen.getByRole("button", { name: /Reveal Solution/i });
    fireEvent.click(revealButton);

    // Modal opens
    expect(screen.getByRole("dialog")).toBeDefined();
    expect(screen.getByText(/Reveal Reference Solution\?/i)).toBeDefined();

    const confirmReveal = screen.getByRole("button", { name: /Confirm Reveal/i });
    fireEvent.click(confirmReveal);

    // Solution code is now displayed
    expect(
      await screen.findByText(/Solution revealed\. This quest will award 0 XP/i),
    ).toBeDefined();
    expect(await screen.findByText("x = 2")).toBeDefined();
    expect(services.toasts.toasts.some((t) => t.message.includes("forfeited"))).toBe(true);
  });

  it("shows review message on reveal if lesson was already completed", async () => {
    const { library, progress, services } = setupInspector();
    await progress.load();
    const loadedLesson = await library.loadLesson("demo", "01-grow");
    const questRef: app.QuestRef = { course: "demo", lesson: loadedLesson };
    await services.lessonSession.open(questRef);

    // Complete the lesson first
    await progress.recordRun(
      {
        courseId: "demo",
        lessonId: "grow",
        courseVersion: "0.1.0",
        baseXp: 20,
      },
      "submit",
      {
        status: "passed",
        tests: [],
        stdoutTail: "",
        stderrTail: "",
        durationMs: 1,
        truncated: false,
      },
    );

    render(
      <ShellProvider services={services}>
        <InspectorPane questRef={questRef} courseVersion="0.1.0" />
      </ShellProvider>,
    );

    const revealButton = screen.getByRole("button", { name: /Reveal Solution/i });
    fireEvent.click(revealButton);
    const confirmReveal = screen.getByRole("button", { name: /Confirm Reveal/i });
    fireEvent.click(confirmReveal);

    expect(await screen.findByText("x = 2")).toBeDefined();
    expect(services.toasts.toasts.some((t) => t.message.includes("revealed for review"))).toBe(
      true,
    );
  });

  it("disables ask tutor button when no provider is configured", async () => {
    const { library, progress, services } = setupInspector();
    await progress.load();
    const loadedLesson = await library.loadLesson("demo", "01-grow");
    const questRef: app.QuestRef = { course: "demo", lesson: loadedLesson };
    await services.lessonSession.open(questRef);

    render(
      <ShellProvider services={services}>
        <InspectorPane questRef={questRef} courseVersion="0.1.0" />
      </ShellProvider>,
    );

    expect(screen.getByText(/AI provider not configured/i)).toBeDefined();
    const askButton = screen.getByRole("button", { name: /Ask (Tutor|Nyx)/i });
    expect(askButton.hasAttribute("disabled")).toBe(true);
  });

  it("allows learner to ask a question and renders tutor conversation", async () => {
    const fakeProvider = testing.createFakeAIProvider({
      answer: "Try using the multiplication operator *.",
    });
    const { library, progress, services } = setupInspector({ provider: fakeProvider });
    await progress.load();
    const loadedLesson = await library.loadLesson("demo", "01-grow");
    const questRef: app.QuestRef = { course: "demo", lesson: loadedLesson };
    await services.lessonSession.open(questRef);

    render(
      <ShellProvider services={services}>
        <InspectorPane questRef={questRef} courseVersion="0.1.0" />
      </ShellProvider>,
    );

    const textarea = screen.getByRole("textbox", { name: /Ask the tutor a question/i });
    fireEvent.change(textarea, { target: { value: "How do I double the value?" } });

    const askButton = screen.getByRole("button", { name: /Ask (Tutor|Nyx)/i });
    expect(askButton.hasAttribute("disabled")).toBe(false);

    fireEvent.click(askButton);

    // Tutor conversation appears
    expect(await screen.findByText(/Tutor Conversation \(1\)/i)).toBeDefined();
    expect(screen.getByText("How do I double the value?")).toBeDefined();
    expect(screen.getByText("Try using the multiplication operator *.")).toBeDefined();
    expect((textarea as HTMLTextAreaElement).value).toBe("");
  });

  it("hides tutor question form on project lessons", async () => {
    const { library, progress, services } = setupInspector({ kind: "project" });
    await progress.load();
    const loadedLesson = await library.loadLesson("demo", "01-grow");
    const questRef: app.QuestRef = { course: "demo", lesson: loadedLesson };
    await services.lessonSession.open(questRef);

    render(
      <ShellProvider services={services}>
        <InspectorPane questRef={questRef} courseVersion="0.1.0" />
      </ShellProvider>,
    );

    expect(screen.queryByRole("textbox", { name: /Ask the tutor a question/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Ask Tutor/i })).toBeNull();
  });
});
