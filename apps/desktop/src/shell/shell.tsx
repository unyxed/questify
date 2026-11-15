import { useCallback, useEffect, useState } from "react";
import { HomeScreen } from "../screens/home/home-screen";
import { LibraryScreen } from "../screens/library/library-screen";
import { MapScreen } from "../screens/map/map-screen";
import { QuestScreen } from "../screens/quest/quest-screen";
import { SettingsScreen } from "../screens/settings/settings-screen";
import { StatsScreen } from "../screens/stats/stats-screen";
import { TreeScreen } from "../screens/tree/tree-screen";
import { CommandBar } from "./command-bar";
import { useServices, useShellState } from "./context";
import { Dock } from "./dock";
import { IssueToasts } from "./issue-toasts";
import { isScreenId, resolveShortcut, type OpenLesson, type ScreenId } from "./navigation";
import { Rail } from "./rail";
import { ScreenPlaceholder } from "./screen-placeholder";
import { TitleBar } from "./title-bar";
import "./overlays.css";
import "./panes.css";
import "./shell-chrome.css";

/** True when a key press belongs to a text field, so single-letter shortcuts must not fire. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/**
 * The workstation: title bar, rail, the current screen, dock, command bar. The app opens on Home.
 * The Library stays mounted (hidden) while another screen shows, so it keeps its place and its
 * loaded lessons.
 */
export function Shell() {
  const { libraryController } = useServices();
  const { layout } = useShellState();
  const [commandsOpen, setCommandsOpen] = useState(false);
  const [screen, setScreen] = useState<ScreenId>("home");
  const [openLesson, setOpenLesson] = useState<OpenLesson | null>(null);
  const reloadLibrary = useCallback(() => {
    libraryController.refresh();
  }, [libraryController]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const shortcut = resolveShortcut(event, {
        typing: isTyping(event.target),
        commandsOpen,
        screen,
        rail: layout.rail,
      });
      if (shortcut === null) return;
      event.preventDefault();
      if (shortcut.type === "commands") setCommandsOpen((open) => !open);
      else setScreen(shortcut.screen);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [commandsOpen, layout.rail, screen]);

  function renderOtherScreen() {
    switch (screen) {
      case "library":
        return null;
      case "home":
        return (
          <HomeScreen
            controller={libraryController}
            active={!commandsOpen}
            onContinue={(course, lesson) => {
              setOpenLesson({ course, lesson });
              setScreen("quest");
            }}
            onLibrary={() => {
              setScreen("library");
            }}
          />
        );
      case "quest":
        return openLesson === null ? (
          <section className="pane screen-placeholder" aria-label="Quest">
            <h1>No quest open</h1>
            <p>Pick a lesson in the Library and press Enter to start it.</p>
            <button
              type="button"
              className="back"
              onClick={() => {
                setScreen("library");
              }}
            >
              Open the Library
            </button>
          </section>
        ) : (
          <QuestScreen
            controller={libraryController}
            open={openLesson}
            onBack={() => {
              setScreen("library");
            }}
          />
        );
      case "stats":
        return (
          <StatsScreen
            controller={libraryController}
            onOpenLesson={(course, lesson) => {
              setOpenLesson({ course, lesson });
              setScreen("quest");
            }}
          />
        );
      case "settings":
        return <SettingsScreen />;
      case "map":
        return (
          <MapScreen
            onOpenLesson={(course, lesson) => {
              setOpenLesson({ course, lesson });
              setScreen("quest");
            }}
            onOpenCourse={() => {
              setScreen("library");
            }}
          />
        );
      case "tree":
        return (
          <TreeScreen
            onOpenLesson={(course, lesson) => {
              setOpenLesson({ course, lesson });
              setScreen("quest");
            }}
            onOpenCourse={() => {
              setScreen("library");
            }}
          />
        );
      default:
        return <ScreenPlaceholder id={screen} />;
    }
  }

  return (
    <div className="app">
      <TitleBar />
      <div className="body">
        <Rail
          active={screen}
          onSelect={(id) => {
            if (isScreenId(id)) setScreen(id);
          }}
        />
        <main className="stage">
          <div className="screen-slot" hidden={screen !== "library"}>
            <LibraryScreen
              controller={libraryController}
              active={screen === "library"}
              onOpenLesson={(course, lesson) => {
                setOpenLesson({ course, lesson });
                setScreen("quest");
              }}
            />
          </div>
          {screen === "library" ? null : <div className="screen-slot">{renderOtherScreen()}</div>}
        </main>
      </div>
      <Dock />
      <IssueToasts />
      <CommandBar
        open={commandsOpen}
        onOpenChange={setCommandsOpen}
        goTo={setScreen}
        reloadLibrary={reloadLibrary}
      />
    </div>
  );
}
