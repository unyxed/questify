import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { python } from "@codemirror/lang-python";
import {
  HighlightStyle,
  bracketMatching,
  indentOnInput,
  syntaxHighlighting,
} from "@codemirror/language";
import { Compartment, type Extension } from "@codemirror/state";
import {
  EditorView,
  drawSelection,
  highlightActiveLine,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { vim } from "@replit/codemirror-vim";
import type { Scheduler } from "../../motion";
import { smoothCaret, type SmoothCaretOptions } from "./smooth-caret";

export type EditorLanguage = "python" | "text";

/** Tokens only: every color is a theme variable, so themes (and light/dark) just work. */
const highlight = HighlightStyle.define([
  { tag: t.keyword, color: "var(--color-accent)" },
  { tag: [t.string, t.special(t.string)], color: "var(--color-success)" },
  { tag: [t.number, t.bool, t.null], color: "var(--color-warn)" },
  { tag: t.comment, color: "var(--color-muted)", fontStyle: "italic" },
  { tag: [t.function(t.variableName), t.definition(t.variableName)], color: "var(--color-focus)" },
  { tag: t.invalid, color: "var(--color-danger)" },
]);

const theme = EditorView.theme({
  "&": {
    height: "100%",
    color: "var(--color-text)",
    backgroundColor: "var(--color-surface)",
    fontSize: "13px",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    position: "relative",
    fontFamily: "var(--font-mono, ui-monospace, monospace)",
    lineHeight: "1.6",
  },
  ".cm-content": { caretColor: "var(--color-text)" },
  ".cm-gutters": {
    backgroundColor: "var(--color-surface)",
    color: "var(--color-muted)",
    border: "none",
  },
  ".cm-activeLine": { backgroundColor: "color-mix(in srgb, var(--color-accent) 8%, transparent)" },
  ".cm-activeLineGutter": { backgroundColor: "transparent", color: "var(--color-text)" },
  ".cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground":
    { backgroundColor: "color-mix(in srgb, var(--color-accent) 30%, transparent)" },
  ".cm-cursor": { borderLeftColor: "var(--color-text)" },
  "&.cm-smooth-caret-on .cm-cursorLayer": { display: "none" },
  ".cm-smooth-caret": {
    position: "absolute",
    left: "0",
    top: "0",
    width: "2px",
    backgroundColor: "var(--color-text)",
    pointerEvents: "none",
    opacity: "0",
    // Width and outline change together when Vim enters normal mode, and the transition lives on
    // the base rule so it also runs on the way back to insert mode.
    transition: "width 90ms ease-out, outline-color 90ms ease-out, background-color 90ms ease-out",
  },
  ".cm-smooth-caret.cm-smooth-caret-block": {
    backgroundColor: "color-mix(in srgb, var(--color-accent) 55%, transparent)",
    outline: "1px solid var(--color-accent)",
    borderRadius: "1px",
    zIndex: "2",
  },
  ".cm-fat-cursor": { background: "var(--color-accent) !important", color: "var(--color-surface)" },
});

/** Reconfigurable pieces, so toggling Vim or the caret never recreates the editor. */
export interface EditorCompartments {
  readonly language: Compartment;
  readonly vim: Compartment;
  readonly caret: Compartment;
}

export function createCompartments(): EditorCompartments {
  return { language: new Compartment(), vim: new Compartment(), caret: new Compartment() };
}

export const languageExtension = (language: EditorLanguage): Extension =>
  language === "python" ? python() : [];

/** Vim mode uses modal keybindings, and with animated caret enabled, its block cursor glides too. */
export const vimExtension = (on: boolean): Extension => (on ? vim() : []);

export function caretExtension(
  animated: boolean,
  _vimOn: boolean,
  scheduler: Scheduler,
  measure?: SmoothCaretOptions["measure"],
): Extension {
  if (!animated) return [];
  return smoothCaret(measure === undefined ? { scheduler } : { scheduler, measure });
}

export interface EditorOptions {
  readonly language: EditorLanguage;
  readonly vim: boolean;
  /** Already false under reduce-motion (the screen decides). */
  readonly animatedCaret: boolean;
  readonly scheduler: Scheduler;
  readonly compartments: EditorCompartments;
  readonly measure?: SmoothCaretOptions["measure"];
}

/**
 * The editor setup. The keymap leaves out Mod-Enter and Mod-Shift-Enter, which the quest screen
 * owns (run and submit), and `Mod-s`, which saves.
 */
export function editorExtensions(o: EditorOptions): Extension[] {
  const reserved = new Set(["Mod-Enter", "Mod-Shift-Enter", "Shift-Mod-Enter", "Mod-s"]);
  const keys = defaultKeymap.filter((b) => !reserved.has(b.key ?? ""));
  return [
    // Vim first, so its keys win over the default keymap.
    o.compartments.vim.of(vimExtension(o.vim)),
    lineNumbers(),
    history(),
    drawSelection(),
    indentOnInput(),
    bracketMatching(),
    highlightActiveLine(),
    syntaxHighlighting(highlight),
    keymap.of([...keys, ...historyKeymap, indentWithTab]),
    o.compartments.language.of(languageExtension(o.language)),
    o.compartments.caret.of(caretExtension(o.animatedCaret, o.vim, o.scheduler, o.measure)),
    theme,
    EditorView.contentAttributes.of({ "aria-label": "Code editor", spellcheck: "false" }),
  ];
}
