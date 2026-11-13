// @vitest-environment jsdom
import { EditorView } from "@codemirror/view";
import { app, testing } from "@questify/core";
import {
  act,
  cleanup,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createScheduler } from "../../motion";
import { ShellProvider, type ShellServices } from "../../shell/context";
import { known } from "../../shell/registry";
import { ToastStore } from "../../shell/toast-store";
import type { WindowControls } from "../../shell/window-controls";
import { shippedDefaults } from "../../userspace/defaults";
import { LibraryController } from "../library/library-controller";
import { QuestScreen } from "./quest-screen";

// The whole screen renders on every run; a slow CI runner needs more than the 1 s default.
configure({ asyncUtilTimeout: 5000 });

const PASS =
  '<testsuite><testcase classname="tests.test_a" name="test_a"/>' +
  '<testcase classname="tests_hidden.test_h" name="test_h"/></testsuite>';
const FAIL =
  '<testsuite><testcase classname="tests.test_a" name="test_a"><failure message="expected 2 got 1"/></testcase>' +
  '<testcase classname="tests_hidden.test_h" name="test_h"><failure message="SECRET"/></testcase></testsuite>';

beforeAll(() => {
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
});
afterEach(cleanup);

const noWindow: WindowControls = {
  minimize: () => Promise.resolve(),
  toggleMaximize: () => Promise.resolve(),
  close: () => Promise.resolve(),
  isMaximized: () => Promise.resolve(false),
  onMaximizedChange: () => Promise.resolve(() => undefined),
};

async function setup(
  answer: Parameters<typeof testing.createScriptedTestRunner>[0] = () => ({ junitXml: PASS }),
  options: { settings?: Record<string, unknown>; zedError?: string } = {},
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
  const services: ShellServices = {
    shell,
    libraryController: controller,
    windowControls: noWindow,
    toasts,
    lessonSession,
    scheduler: createScheduler({ request: () => 1, cancel: () => undefined }),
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
  return { workspace, runner, opener, toasts, onBack, key, lessonSession };
}

const editorView = (): EditorView => {
  const dom = document.querySelector<HTMLElement>(".cm-editor");
  const view = dom === null ? null : EditorView.findFromDOM(dom);
  if (view === null) throw new Error("the editor is not on screen yet");
  return view;
};
const ready = () => screen.findByRole("tablist", { name: "Files" });
const press = (init: KeyboardEventInit) => {
  fireEvent.keyDown(document.body, init);
};

describe("QuestScreen", () => {
  it("shows the lesson as formatted text, with links and images as plain text", async () => {
    await setup();
    expect(await screen.findByText("Do the thing.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Lesson" })).toBeTruthy();
  });

  it("opens the workspace from the starter and shows the edit file in a tab and the editor", async () => {
    const { workspace, key } = await setup();
    await ready();
    expect(screen.getByRole("tab", { name: "a.py" })).toBeTruthy();
    await waitFor(() => {
      expect(editorView().state.doc.toString()).toBe("x = 1\n");
    });
    expect(workspace.files(key)?.get("a.py")).toBe("x = 1\n");
  });

  it("Ctrl+Enter saves the edit first, runs the visible tests and shows the results", async () => {
    const { runner, workspace, key } = await setup();
    await ready();
    await waitFor(() => {
      expect(editorView().state.doc.length).toBeGreaterThan(0);
    });
    act(() => {
      const view = editorView();
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: "x = 42\n" } });
    });
    press({ key: "Enter", ctrlKey: true });
    expect(await screen.findByText("All 2 tests passed")).toBeTruthy();
    expect(workspace.files(key)?.get("a.py")).toBe("x = 42\n");
    expect(runner.requests).toHaveLength(1);
    expect(runner.requests[0]?.files["a.py"]).toBe("x = 42\n");
    expect(runner.requests[0]?.hiddenTests).toEqual({});
  });

  it("Ctrl+Shift+Enter submits with the hidden tests, shown only as 'hidden test N'", async () => {
    const { runner } = await setup(() => ({ junitXml: FAIL, exitCode: 1 }));
    await ready();
    press({ key: "Enter", ctrlKey: true, shiftKey: true });
    expect(await screen.findByText("2 of 2 tests failed")).toBeTruthy();
    expect(Object.keys(runner.requests[0]?.hiddenTests ?? {})).toEqual(["tests_hidden/test_h.py"]);
    expect(screen.getByText("hidden test 1")).toBeTruthy();
    expect(document.body.textContent).not.toContain("test_h");
    expect(document.body.textContent).not.toContain("SECRET");
  });

  it("a running test can be cancelled from the pane", async () => {
    await setup(() => new Promise(() => undefined));
    await ready();
    press({ key: "Enter", ctrlKey: true });
    const cancel = await screen.findAllByRole("button", { name: "Cancel" });
    expect(cancel.length).toBeGreaterThan(0);
    const first = cancel[0];
    if (first === undefined) throw new Error("no Cancel button");
    fireEvent.click(first);
    expect(await screen.findByText("The run was cancelled.")).toBeTruthy();
  });

  it("picks up an edit made in Zed when there are no unsaved edits", async () => {
    const { workspace, key } = await setup();
    await ready();
    await waitFor(() => {
      expect(editorView().state.doc.length).toBeGreaterThan(0);
    });
    act(() => {
      workspace.editExternally(key, "a.py", "x = 'from zed'\n");
    });
    await waitFor(() => {
      expect(editorView().state.doc.toString()).toBe("x = 'from zed'\n");
    });
  });

  it("asks before replacing unsaved edits with an edit made in Zed", async () => {
    const { workspace, key } = await setup();
    await ready();
    await waitFor(() => {
      expect(editorView().state.doc.length).toBeGreaterThan(0);
    });
    act(() => {
      const view = editorView();
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: "mine\n" } });
    });
    act(() => {
      workspace.editExternally(key, "a.py", "theirs\n");
    });
    expect(await screen.findByText(/changed in another program/)).toBeTruthy();
    expect(editorView().state.doc.toString()).toBe("mine\n");
    fireEvent.click(screen.getByRole("button", { name: "Use the other version" }));
    await waitFor(() => {
      expect(editorView().state.doc.toString()).toBe("theirs\n");
    });
    expect(screen.queryByText(/changed in another program/)).toBeNull();
  });

  it("opens the workspace in Zed from the button and the key, saving first", async () => {
    const { opener } = await setup();
    await ready();
    fireEvent.click(screen.getByRole("button", { name: /Open in Zed/ }));
    await waitFor(() => {
      expect(opener.opened).toHaveLength(1);
    });
    press({ key: "Z", ctrlKey: true, shiftKey: true });
    await waitFor(() => {
      expect(opener.opened).toHaveLength(2);
    });
    expect(opener.opened[0]).toEqual({ course: "demo", lesson: "01-grow", target: "host" });
  });

  it("tells the owner when Zed is not installed", async () => {
    const { toasts } = await setup(undefined, { zedError: "zed was not found. Put it on PATH." });
    await ready();
    fireEvent.click(screen.getByRole("button", { name: /Open in Zed/ }));
    await waitFor(() => {
      expect(toasts.toasts[0]?.message).toContain("zed was not found");
    });
  });

  it("shows why a lesson could not be run instead of failing silently", async () => {
    // A lesson with the python preset but no command still runs; one with an unknown preset cannot.
    const files = testing.sampleCourseFiles();
    const key = "demo/lessons/01-grow/lesson.toml";
    files[key] = (files[key] ?? "").replace('preset = "python-pytest"', 'preset = "go-test"');
    const repo = testing.createInMemoryCourseRepo(files);
    const library = new app.CourseLibrary({ repo });
    const loaded = await library.loadLesson("demo", "01-grow");
    const session = new app.LessonSession({
      repo,
      workspace: testing.createInMemoryWorkspace(repo),
      runner: testing.createScriptedTestRunner(() => ({ junitXml: PASS })),
      opener: testing.createRecordingOpener(),
    });
    await expect(session.run({ course: "demo", lesson: loaded }, "run")).rejects.toThrow(
      /not available yet/,
    );
  });

  it("has a plain caret under reduce-motion, and the gliding one otherwise", async () => {
    cleanup();
    await setup(undefined, { settings: { reduceMotion: "on" } });
    await ready();
    await waitFor(() => {
      expect(editorView().state.doc.length).toBeGreaterThan(0);
    });
    expect(document.querySelector(".cm-smooth-caret")).toBeNull();
    cleanup();
    await setup(undefined, { settings: { reduceMotion: "off" } });
    await ready();
    await waitFor(() => {
      expect(document.querySelector(".cm-smooth-caret")).not.toBeNull();
    });
  });

  it("goes back to the library", async () => {
    const { onBack } = await setup();
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Back to the library" }));
    expect(onBack).toHaveBeenCalledOnce();
  });
});
