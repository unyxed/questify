import { type Extension } from "@codemirror/state";
import { ViewPlugin, type EditorView, type ViewUpdate } from "@codemirror/view";
import { getCM } from "@replit/codemirror-vim";
import { smoothToward, type Scheduler } from "../../motion";

/** Where the caret should be, in the scroller content coordinates (px). */
export interface CaretSpot {
  readonly left: number;
  readonly top: number;
  readonly height: number;
  readonly width?: number;
  readonly isBlock?: boolean;
}

export interface SmoothCaretOptions {
  readonly scheduler: Scheduler;
  /** Time constant of the glide in ms (smaller is snappier). */
  readonly tauMs?: number;
  /** Where the caret is. Defaults to measuring the editor; tests pass a stub (jsdom has no layout). */
  readonly measure?: (view: EditorView) => CaretSpot | null;
}

const SNAP_PX = 0.5;

function measureCaret(view: EditorView): CaretSpot | null {
  const head = view.state.selection.main.head;
  const cm = getCM(view);
  const isVim = cm !== null;
  const isBlock = Boolean(
    isVim && (!cm.state.vim || !cm.state.vim.insertMode || cm.state.overwrite),
  );

  let measurePos = head;
  if (isBlock && view.state.selection.main.anchor < head && head > 0) {
    const letter = view.state.sliceDoc(head, head + 1);
    if (letter !== "\n") measurePos = head - 1;
  }

  const rect = view.coordsAtPos(measurePos);
  if (rect === null) return null;
  const scroller = view.scrollDOM.getBoundingClientRect();

  let width = 2;
  if (isBlock) {
    const charCoords = view.coordsForChar(measurePos);
    if (charCoords) {
      width = Math.max(charCoords.right - charCoords.left, 4);
    } else {
      const defW = view.defaultCharacterWidth;
      width = defW > 0 ? defW : 8.5;
    }
  }

  return {
    left: rect.left - scroller.left + view.scrollDOM.scrollLeft,
    top: rect.top - scroller.top + view.scrollDOM.scrollTop,
    height: rect.bottom - rect.top,
    width,
    isBlock,
  };
}

/**
 * A caret that glides to where you move it. It animates only through the shared scheduler (so it
 * costs nothing while idle, and the loop stops the moment the caret arrives) and is simply not
 * installed under reduce-motion, which leaves CodeMirror's plain caret. The first placement and
 * the placement after a refocus are instant; only moves glide.
 */
export function smoothCaret(options: SmoothCaretOptions): Extension {
  const tau = options.tauMs ?? 22;
  const measure = options.measure ?? measureCaret;

  return ViewPlugin.fromClass(
    class {
      readonly #el: HTMLElement;
      #stop: (() => void) | null = null;
      #x = 0;
      #y = 0;
      #tx = 0;
      #ty = 0;
      #placed = false;

      constructor(readonly view: EditorView) {
        this.#el = document.createElement("div");
        this.#el.className = "cm-smooth-caret";
        this.#el.setAttribute("aria-hidden", "true");
        view.scrollDOM.appendChild(this.#el);
        view.dom.classList.add("cm-smooth-caret-on");
        this.#schedule();
      }

      update(update: ViewUpdate) {
        if (
          update.selectionSet ||
          update.docChanged ||
          update.geometryChanged ||
          update.focusChanged
        ) {
          if (update.focusChanged) this.#placed = false; // come back where you are, no glide
          this.#schedule();
        }
      }

      #schedule() {
        this.view.requestMeasure({
          key: this,
          read: (view) => {
            const spot = measure(view);
            const cm = getCM(view);
            const isVim = cm !== null;
            const visible =
              view.hasFocus && spot !== null && (view.state.selection.main.empty || isVim);
            return { spot, visible };
          },
          write: ({ spot, visible }) => {
            this.#el.style.opacity = visible && spot !== null ? "1" : "0";
            if (spot === null) return;
            this.#el.style.height = `${String(spot.height)}px`;
            const width = spot.width ?? 2;
            this.#el.style.width = `${String(width)}px`;
            if (spot.isBlock) {
              this.#el.classList.add("cm-smooth-caret-block");
            } else {
              this.#el.classList.remove("cm-smooth-caret-block");
            }
            this.#tx = spot.left;
            this.#ty = spot.top;
            if (!this.#placed) {
              this.#placed = true;
              this.#snap();
              return;
            }
            this.#glide();
          },
        });
      }

      #snap() {
        this.#stop?.();
        this.#stop = null;
        this.#x = this.#tx;
        this.#y = this.#ty;
        this.#paint();
      }

      #glide() {
        if (this.#stop !== null) return; // already gliding; it reads the new target each frame
        this.#stop = options.scheduler.subscribe((dt) => {
          this.#x = smoothToward(this.#x, this.#tx, dt, tau);
          this.#y = smoothToward(this.#y, this.#ty, dt, tau);
          if (Math.abs(this.#x - this.#tx) < SNAP_PX && Math.abs(this.#y - this.#ty) < SNAP_PX) {
            this.#x = this.#tx;
            this.#y = this.#ty;
            this.#paint();
            this.#stop = null;
            return false; // arrived: the loop stops
          }
          this.#paint();
          return undefined;
        });
      }

      #paint() {
        this.#el.style.transform = `translate(${String(this.#x)}px, ${String(this.#y)}px)`;
      }

      destroy() {
        this.#stop?.();
        this.#stop = null;
        this.#el.remove();
        this.view.dom.classList.remove("cm-smooth-caret-on");
      }
    },
  );
}
