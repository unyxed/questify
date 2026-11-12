import { Copy, Minus, Square, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useServices, useShellState } from "./context";

/** Frameless window chrome (ADR 0014): drag region, context title, and the window buttons. */
export function TitleBar() {
  const { windowControls: win } = useServices();
  const { layout } = useShellState();
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    let off: (() => void) | undefined;
    let alive = true;
    void win.isMaximized().then((m) => {
      if (alive) setMaximized(m);
    });
    void win.onMaximizedChange(setMaximized).then((unlisten) => {
      if (alive) off = unlisten;
      else unlisten();
    });
    return () => {
      alive = false;
      off?.();
    };
  }, [win]);

  return (
    <header className="titlebar" data-tauri-drag-region>
      <div className="titlebar-brand" data-tauri-drag-region>
        <span className="titlebar-mark" aria-hidden="true" />
        <span className="titlebar-name" data-tauri-drag-region>
          questify
        </span>
        <span className="titlebar-context" data-tauri-drag-region>
          {layout.name}
        </span>
      </div>
      <div className="titlebar-buttons">
        <button type="button" aria-label="Minimize" onClick={() => void win.minimize()}>
          <Minus size={14} strokeWidth={1.5} />
        </button>
        <button
          type="button"
          aria-label={maximized ? "Restore" : "Maximize"}
          onClick={() => void win.toggleMaximize()}
        >
          {maximized ? (
            <Copy size={12} strokeWidth={1.5} />
          ) : (
            <Square size={11} strokeWidth={1.5} />
          )}
        </button>
        <button type="button" className="close" aria-label="Close" onClick={() => void win.close()}>
          <X size={15} strokeWidth={1.5} />
        </button>
      </div>
    </header>
  );
}
