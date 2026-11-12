import { Annotation, EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { useEffect, useRef, useState } from "react";
import type { Scheduler } from "../../motion";
import {
  caretExtension,
  createCompartments,
  editorExtensions,
  languageExtension,
  vimExtension,
  type EditorLanguage,
} from "./extensions";
import "./code-editor.css";

/** Marks a change that came from outside (a reload from disk), so it is not reported as typing. */
const External = Annotation.define<boolean>();

export interface CodeEditorProps {
  /** Identifies the document (for example the file name); a new id starts a fresh editor state. */
  readonly docId: string;
  /** The text. When it differs from what the editor holds (an outside reload), the editor adopts it. */
  readonly value: string;
  /** Called with the full text after every edit the user makes. */
  readonly onChange: (text: string) => void;
  readonly language: EditorLanguage;
  readonly vim: boolean;
  /** Already false under reduce-motion: the caller resolves the setting. */
  readonly animatedCaret: boolean;
  readonly scheduler: Scheduler;
  readonly label: string;
  readonly autoFocus?: boolean;
}

/** The built-in code editor (CodeMirror 6): Python highlighting, optional Vim mode, gliding caret. */
export function CodeEditor(props: CodeEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const [compartments] = useState(createCompartments);
  const latest = useRef(props);
  // First effect, so the others (run in order) always read the current props.
  useEffect(() => {
    latest.current = props;
  });

  // One editor for the life of the component; a new docId swaps in a fresh state (own undo history).
  useEffect(() => {
    const parent = host.current;
    if (parent === null) return undefined;
    const editor = new EditorView({ parent });
    view.current = editor;
    return () => {
      editor.destroy();
      view.current = null;
    };
  }, []);

  useEffect(() => {
    const editor = view.current;
    if (editor === null) return;
    const p = latest.current;
    editor.setState(
      EditorState.create({
        doc: p.value,
        extensions: [
          ...editorExtensions({
            language: p.language,
            vim: p.vim,
            animatedCaret: p.animatedCaret,
            scheduler: p.scheduler,
            compartments,
          }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged && !update.transactions.some((tr) => tr.annotation(External))) {
              latest.current.onChange(update.state.doc.toString());
            }
          }),
        ],
      }),
    );
    if (p.autoFocus === true) editor.focus();
  }, [props.docId, compartments]);

  // Settings change in place: no new editor, no lost cursor or undo history.
  useEffect(() => {
    view.current?.dispatch({
      effects: [
        compartments.language.reconfigure(languageExtension(props.language)),
        compartments.vim.reconfigure(vimExtension(props.vim)),
        compartments.caret.reconfigure(
          caretExtension(props.animatedCaret, props.vim, props.scheduler),
        ),
      ],
    });
  }, [props.language, props.vim, props.animatedCaret, props.scheduler, compartments]);

  // The file changed on disk (Zed) and the caller decided to adopt it.
  useEffect(() => {
    const editor = view.current;
    if (editor === null) return;
    const current = editor.state.doc.toString();
    if (current !== props.value) {
      editor.dispatch({
        changes: { from: 0, to: current.length, insert: props.value },
        annotations: External.of(true),
      });
    }
  }, [props.value]);

  return <div ref={host} className="code-editor" role="group" aria-label={props.label} />;
}
