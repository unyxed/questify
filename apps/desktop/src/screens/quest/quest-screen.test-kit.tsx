// @vitest-environment jsdom
// Shared setup for the quest screen tests: a whole screen on in-memory fakes.
import { EditorView } from "@codemirror/view";
import { app, domain, testing, type ports } from "@questify/core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import { createScheduler } from "../../motion";
import { PetStore } from "../../shell/pet-store";
import { ShellProvider, type ShellServices } from "../../shell/context";
import { known } from "../../shell/registry";
import { ToastStore } from "../../shell/toast-store";
import type { WindowControls } from "../../shell/window-controls";
import { shippedDefaults } from "../../userspace/defaults";
import { LibraryController } from "../library/library-controller";
import { QuestScreen } from "./quest-screen";

export const PASS =
  '<testsuite><testcase classname="tests.test_a" name="test_a"/>' +
  '<testcase classname="tests_hidden.test_h" name="test_h"/></testsuite>';
export const FAIL =
  '<testsuite><testcase classname="tests.test_a" name="test_a"><failure message="expected 2 got 1"/></testcase>' +
  '<testcase classname="tests_hidden.test_h" name="test_h"><failure message="SECRET"/></testcase></testsuite>';

/** jsdom has no layout, observers or media queries; the screen and CodeMirror only need these to exist. */
export function installDomStubs(): void {
  // jsdom has no layout, observers or media queries; the screen and CodeMirror only need these to exist.
  const rect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 };
  Range.prototype.getBoundingClientRect = () => ({ ...rect, toJSON: () => rect });
  Range.prototype.getClientRects = () => ({
    length: 0,
    item: () => null,
    [Symbol.iterator]: [][Symbol.iterator],
  });
  class NoopObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal("ResizeObserver", NoopObserver);
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

const noWindow: WindowControls = {
  minimize: () => Promise.resolve(),
  toggleMaximize: () => Promise.resolve(),
  close: () => Promise.resolve(),
  isMaximized: () => Promise.resolve(false),
  onMaximizedChange: () => Promise.resolve(() => undefined),
};

export async function setup(
  answer: Parameters<typeof testing.createScriptedTestRunner>[0] = () => ({ junitXml: PASS }),
  options: {
    settings?: Record<string, unknown>;
    zedError?: string;
    store?: ports.EventStore;
  } = {},
) {
  const repo = testing.createInMemoryCourseRepo(testing.sampleCourseFiles());
  const library = new app.CourseLibrary({ repo });
  const controller = new LibraryController(library, Promise.resolve(), () => []);
  const workspace = testing.createInMemoryWorkspace(repo);
  const runner = testing.createScriptedTestRunner(answer);
  const opener = testing.createRecordingOpener(options.zedError);
  const lessonSession = new app.LessonSession({ repo, workspace, runner, opener });
  const space = testing.createInMemoryUserSpace();
  if (options.settings) space.files.set("settings/settings", JSON.stringify(options.settings));
  const shell = new app.ShellConfig({ userSpace: space, defaults: shippedDefaults, known });
  await shell.start("dark");
  const toasts = new ToastStore();
  const clock = testing.createFixedClock("2026-11-13T10:00:00.000Z");
  const logger = testing.createRecordingLogger();
  const store = options.store ?? testing.createInMemoryEventStore();
  const progress = new app.Progress({
    log: new app.EventLog({ store, clock, logger }),
    clock,
    dayOf: domain.makeDayOf(() => 0),
    logger,
  });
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
    hintService: new app.HintService(progress),
    appConfig,
    diagnostics,
    scheduler,
    petStore,
  };
  const onBack = vi.fn();
  render(
    <ShellProvider services={services}>
      <QuestScreen
        controller={controller}
        open={{ course: "demo", lesson: "01-grow" }}
        onBack={onBack}
      />
    </ShellProvider>,
  );
  const key = { course: "demo", lesson: "01-grow", target: "host" as const };
  return { workspace, runner, opener, toasts, onBack, key, lessonSession, progress, store };
}

export const editorView = (): EditorView => {
  const dom = document.querySelector<HTMLElement>(".cm-editor");
  const view = dom === null ? null : EditorView.findFromDOM(dom);
  if (view === null) throw new Error("the editor is not on screen yet");
  return view;
};
/**
 * The screen is ready when its tablist shows. The Ctrl+Enter listener is attached by a passive
 * effect of that same commit, which React may still have queued when a slow machine resolves the
 * wait; flushing it here means a key press right after cannot be lost.
 */
export const ready = async () => {
  const tabs = await screen.findByRole("tablist", { name: "Files" });
  await act(() => Promise.resolve());
  return tabs;
};
export const press = (init: KeyboardEventInit) => {
  fireEvent.keyDown(document.body, init);
};
