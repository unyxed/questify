import { useState, useSyncExternalStore } from "react";
import type { Scheduler } from "../../motion";
import { CodeEditor } from "../../views";
import type { QuestFiles } from "./quest-files";

function languageOf(path: string): "python" | "text" {
  return path.endsWith(".py") ? "python" : "text";
}

export interface EditorPaneProps {
  readonly files: QuestFiles;
  readonly vim: boolean;
  /** Already false under reduce-motion. */
  readonly animatedCaret: boolean;
  readonly scheduler: Scheduler;
}

/** File tabs for the lesson edit files, the editor, and the banners for a save problem or a conflict. */
export function EditorPane({ files, vim, animatedCaret, scheduler }: EditorPaneProps) {
  const state = useSyncExternalStore(files.subscribe, () => files.state);
  const [active, setActive] = useState(files.paths[0] ?? "");
  const current = state.get(active);
  const dirty = (path: string) => {
    const s = state.get(path);
    return s !== undefined && s.text !== s.saved;
  };

  return (
    <section className="view editor-view" aria-label="Editor">
      <div className="editor-tabs" role="tablist" aria-label="Files">
        {files.paths.map((path) => (
          <button
            key={path}
            type="button"
            role="tab"
            id={`tab-${path}`}
            aria-selected={path === active}
            aria-controls="editor-panel"
            className="editor-tab"
            onClick={() => {
              setActive(path);
            }}
          >
            {path}
            {dirty(path) ? (
              <span className="dirty" role="img" aria-label="unsaved changes">
                {" •"}
              </span>
            ) : null}
          </button>
        ))}
      </div>
      {current?.conflict == null ? null : (
        <div className="editor-banner warn" role="alert">
          <span>{active} was changed in another program while you have unsaved edits.</span>
          <button
            type="button"
            onClick={() => {
              files.resolveConflict(active, "keep");
            }}
          >
            Keep mine
          </button>
          <button
            type="button"
            onClick={() => {
              files.resolveConflict(active, "disk");
            }}
          >
            Use the other version
          </button>
        </div>
      )}
      {current?.error == null ? null : (
        <div className="editor-banner error" role="alert">
          Could not save {active}: {current.error}. Your text is still here.
        </div>
      )}
      <div
        id="editor-panel"
        role="tabpanel"
        aria-labelledby={`tab-${active}`}
        className="editor-host"
      >
        {current === undefined ? null : (
          <CodeEditor
            docId={active}
            value={current.text}
            onChange={(text) => {
              files.edit(active, text);
            }}
            language={languageOf(active)}
            vim={vim}
            animatedCaret={animatedCaret}
            scheduler={scheduler}
            label={active}
            autoFocus
          />
        )}
      </div>
    </section>
  );
}
