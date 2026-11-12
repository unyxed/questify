import { useEffect, useState } from "react";
import { CommandBar } from "./command-bar";
import { useShellState } from "./context";
import { Dock } from "./dock";
import { IssueToasts } from "./issue-toasts";
import { PaneGrid } from "./pane-grid";
import { Rail } from "./rail";
import { TitleBar } from "./title-bar";
import "./overlays.css";
import "./panes.css";
import "./shell-chrome.css";

/** The workstation: title bar, rail, stage (pane tree from the layout file), dock, command bar. */
export function Shell() {
  const { layout, layoutName } = useShellState();
  const [commandsOpen, setCommandsOpen] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandsOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div className="app">
      <TitleBar />
      <div className="body">
        <Rail />
        <main className="stage">
          <PaneGrid layoutName={layoutName} root={layout.root} />
        </main>
      </div>
      <Dock />
      <IssueToasts />
      <CommandBar open={commandsOpen} onOpenChange={setCommandsOpen} />
    </div>
  );
}
