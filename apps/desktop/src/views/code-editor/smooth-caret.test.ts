// @vitest-environment jsdom
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createScheduler, type FrameSource } from "../../motion";
import { smoothCaret, type CaretSpot } from "./smooth-caret";

beforeAll(() => {
  const rect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 };
  Range.prototype.getBoundingClientRect = () => ({ ...rect, toJSON: () => rect });
  Range.prototype.getClientRects = () => ({
    length: 0,
    item: () => null,
    [Symbol.iterator]: [][Symbol.iterator],
  });
});

function fakeFrames() {
  let next = 1;
  const pending = new Map<number, (now: number) => void>();
  const source: FrameSource = {
    request(cb) {
      const id = next++;
      pending.set(id, cb);
      return id;
    },
    cancel(id) {
      pending.delete(id);
    },
  };
  return {
    source,
    step(now: number) {
      const callbacks = [...pending.values()];
      pending.clear();
      callbacks.forEach((cb) => {
        cb(now);
      });
    },
  };
}

/** Runs CodeMirror pending measures now (`measure` is not in its public types; it exists). */
const flush = (view: EditorView) => {
  (view as unknown as { measure: () => void }).measure();
};

const views: EditorView[] = [];
afterEach(() => {
  views.splice(0).forEach((v) => {
    v.destroy();
  });
});

/** An editor whose caret position we control (jsdom cannot lay text out). */
function setup() {
  const frames = fakeFrames();
  const scheduler = createScheduler(frames.source);
  let spot: CaretSpot = { left: 10, top: 20, height: 18 };
  const view = new EditorView({
    parent: document.body,
    state: EditorState.create({
      doc: "hello world",
      extensions: [smoothCaret({ scheduler, measure: () => spot })],
    }),
  });
  views.push(view);
  // Pretend the editor is focused so the caret is shown.
  Object.defineProperty(view, "hasFocus", { get: () => true });
  const caret = (): HTMLElement => {
    const el = view.dom.querySelector<HTMLElement>(".cm-smooth-caret");
    if (el === null) throw new Error("the caret element is missing");
    return el;
  };
  const move = (to: CaretSpot, anchor: number) => {
    spot = to;
    view.dispatch({ selection: { anchor } });
    flush(view);
  };
  return { view, scheduler, frames, caret, move };
}

describe("smoothCaret", () => {
  it("places the caret instantly the first time and runs no loop", () => {
    const { scheduler, caret, move } = setup();
    move({ left: 10, top: 20, height: 18 }, 1);
    expect(caret().style.transform).toBe("translate(10px, 20px)");
    expect(caret().style.height).toBe("18px");
    expect(caret().style.opacity).toBe("1");
    expect(scheduler.active).toBe(0);
  });

  it("glides to a new spot through the scheduler, then goes idle again", () => {
    const { scheduler, frames, caret, move } = setup();
    move({ left: 10, top: 20, height: 18 }, 1);
    move({ left: 110, top: 20, height: 18 }, 5);
    expect(scheduler.active).toBe(1);
    let now = 0;
    let steps = 0;
    while (scheduler.active > 0 && steps < 200) {
      frames.step((now += 16));
      steps += 1;
    }
    expect(scheduler.active).toBe(0);
    expect(steps).toBeGreaterThan(3); // it really glided, it did not jump
    expect(steps).toBeLessThan(60); // and it arrives quickly
    expect(caret().style.transform).toBe("translate(110px, 20px)");
  });

  it("heads for the newest spot when moved again mid-glide, with one subscription", () => {
    const { scheduler, frames, caret, move } = setup();
    move({ left: 0, top: 0, height: 18 }, 1);
    move({ left: 100, top: 0, height: 18 }, 3);
    frames.step(16);
    frames.step(32);
    move({ left: 40, top: 36, height: 18 }, 6);
    expect(scheduler.active).toBe(1);
    let now = 32;
    while (scheduler.active > 0) frames.step((now += 16));
    expect(caret().style.transform).toBe("translate(40px, 36px)");
  });

  it("hides the caret while a range is selected", () => {
    const { view, caret, move } = setup();
    move({ left: 10, top: 20, height: 18 }, 1);
    view.dispatch({ selection: { anchor: 0, head: 5 } });
    flush(view);
    expect(caret().style.opacity).toBe("0");
  });

  it("stops its loop and removes its element when the editor is destroyed mid-glide", () => {
    const { view, scheduler, move } = setup();
    move({ left: 0, top: 0, height: 18 }, 1);
    move({ left: 200, top: 0, height: 18 }, 4);
    expect(scheduler.active).toBe(1);
    view.destroy();
    expect(scheduler.active).toBe(0);
    expect(document.querySelector(".cm-smooth-caret")).toBeNull();
  });

  it("adapts width and applies block class when measuring a block cursor spot", () => {
    const { caret, move } = setup();
    move({ left: 10, top: 20, height: 18, width: 9, isBlock: true }, 1);
    expect(caret().style.width).toBe("9px");
    expect(caret().classList.contains("cm-smooth-caret-block")).toBe(true);

    move({ left: 20, top: 20, height: 18, width: 2, isBlock: false }, 2);
    expect(caret().style.width).toBe("2px");
    expect(caret().classList.contains("cm-smooth-caret-block")).toBe(false);
  });
});
