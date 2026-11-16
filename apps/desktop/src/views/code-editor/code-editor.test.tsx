// @vitest-environment jsdom
import { EditorView } from "@codemirror/view";
import { getCM } from "@replit/codemirror-vim";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createScheduler, type FrameSource } from "../../motion";
import { CodeEditor, type CodeEditorProps } from "./code-editor";

// jsdom has no layout; CodeMirror only needs these to exist.
beforeAll(() => {
  const rect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 };
  Range.prototype.getBoundingClientRect = () => ({ ...rect, toJSON: () => rect });
  Range.prototype.getClientRects = () => ({
    length: 0,
    item: () => null,
    [Symbol.iterator]: [][Symbol.iterator],
  });
});
afterEach(cleanup);

const idleFrames: FrameSource = { request: () => 1, cancel: () => undefined };

function props(over: Partial<CodeEditorProps> = {}): CodeEditorProps {
  return {
    docId: "grow.py",
    value: "def grow(items, x):\n    pass\n",
    onChange: () => undefined,
    language: "python",
    vim: false,
    animatedCaret: false,
    scheduler: createScheduler(idleFrames),
    label: "grow.py",
    ...over,
  };
}

const viewOf = (container: HTMLElement): EditorView => {
  const dom = container.querySelector<HTMLElement>(".cm-editor");
  const found = dom === null ? null : EditorView.findFromDOM(dom);
  if (found === null) throw new Error("no editor in the page");
  return found;
};

describe("CodeEditor", () => {
  it("shows the text, labelled for screen readers", () => {
    const { container, getByRole } = render(<CodeEditor {...props()} />);
    expect(viewOf(container).state.doc.toString()).toBe("def grow(items, x):\n    pass\n");
    expect(getByRole("group", { name: "grow.py" })).toBeTruthy();
    expect(container.querySelector(".cm-content")?.getAttribute("aria-label")).toBe("Code editor");
  });

  it("reports what the user types, as the full text", () => {
    const seen: string[] = [];
    const { container } = render(<CodeEditor {...props({ onChange: (t) => seen.push(t) })} />);
    const view = viewOf(container);
    act(() => {
      view.dispatch({ changes: { from: view.state.doc.length, insert: "# done" } });
    });
    expect(seen).toEqual(["def grow(items, x):\n    pass\n# done"]);
  });

  it("adopts a new value from outside without reporting it as typing", () => {
    const seen: string[] = [];
    const base = props({ onChange: (t) => seen.push(t) });
    const { container, rerender } = render(<CodeEditor {...base} />);
    rerender(<CodeEditor {...base} value="changed in zed" />);
    expect(viewOf(container).state.doc.toString()).toBe("changed in zed");
    expect(seen).toEqual([]);
  });

  it("starts a fresh document for another file", () => {
    const base = props();
    const { container, rerender } = render(<CodeEditor {...base} />);
    rerender(<CodeEditor {...base} docId="other.py" value="other" />);
    expect(viewOf(container).state.doc.toString()).toBe("other");
  });

  it("turns Vim mode on and off in place, keeping the text", () => {
    const base = props();
    const { container, rerender } = render(<CodeEditor {...base} />);
    expect(getCM(viewOf(container))).toBeNull();
    rerender(<CodeEditor {...base} vim />);
    expect(getCM(viewOf(container))).not.toBeNull();
    expect(viewOf(container).state.doc.toString()).toBe(base.value);
    rerender(<CodeEditor {...base} vim={false} />);
    expect(getCM(viewOf(container))).toBeNull();
  });

  it("never installs the gliding caret when it is off (reduce-motion), whatever the cursor does", () => {
    const scheduler = createScheduler(idleFrames);
    const { container } = render(<CodeEditor {...props({ animatedCaret: false, scheduler })} />);
    const view = viewOf(container);
    act(() => {
      view.dispatch({ selection: { anchor: 5 } });
      view.dispatch({ selection: { anchor: 12 } });
    });
    expect(container.querySelector(".cm-smooth-caret")).toBeNull();
    expect(container.querySelector(".cm-smooth-caret-on")).toBeNull();
    expect(scheduler.active).toBe(0);
  });

  it("installs the gliding caret when on, and removes it when turned off", () => {
    const base = props({ animatedCaret: true });
    const { container, rerender } = render(<CodeEditor {...base} />);
    expect(container.querySelector(".cm-smooth-caret")).not.toBeNull();
    rerender(<CodeEditor {...base} animatedCaret={false} />);
    expect(container.querySelector(".cm-smooth-caret")).toBeNull();
  });

  it("runs the gliding caret together with Vim mode (animating the block cursor)", () => {
    const { container } = render(<CodeEditor {...props({ animatedCaret: true, vim: true })} />);
    expect(container.querySelector(".cm-smooth-caret")).not.toBeNull();
    expect(container.querySelector(".cm-smooth-caret-on")).not.toBeNull();
  });
});
