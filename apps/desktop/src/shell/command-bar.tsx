import { Command } from "cmdk";
import { useMemo } from "react";
import { buildCommands } from "./commands";
import { useServices } from "./context";
import type { ScreenId } from "./navigation";

/** Ctrl/Cmd+K palette. Reaches every shell action; the mouse is optional. */
export function CommandBar(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goTo: (screen: ScreenId) => void;
  reloadLibrary: () => void;
}) {
  const { shell, toasts, degradation } = useServices();
  const commands = useMemo(
    () =>
      buildCommands({
        updateSettings: (patch) => shell.updateSettings(patch),
        goTo: props.goTo,
        reloadLibrary: props.reloadLibrary,
        resetMotion: () => {
          degradation?.reset();
        },
      }),
    [shell, props.goTo, props.reloadLibrary, degradation],
  );
  const groups = [...new Set(commands.map((c) => c.group))];

  return (
    <Command.Dialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      label="Command bar"
      overlayClassName="cmdk-overlay"
      contentClassName="cmdk-content"
    >
      <Command.Input placeholder="Type a command…" />
      <Command.List>
        <Command.Empty>No matching command</Command.Empty>
        {groups.map((group) => (
          <Command.Group key={group} heading={group}>
            {commands
              .filter((c) => c.group === group)
              .map((c) => (
                <Command.Item
                  key={c.id}
                  value={`${c.title} ${c.keywords.join(" ")}`}
                  onSelect={() => {
                    props.onOpenChange(false);
                    c.run().catch((error: unknown) => {
                      toasts.push({
                        severity: "error",
                        title: c.title,
                        message: error instanceof Error ? error.message : "That did not work.",
                      });
                    });
                  }}
                >
                  {c.title}
                </Command.Item>
              ))}
          </Command.Group>
        ))}
      </Command.List>
    </Command.Dialog>
  );
}
