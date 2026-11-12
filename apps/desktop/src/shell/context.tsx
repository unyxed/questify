import type { app } from "@questify/core";
import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import type { LibraryController } from "../screens/library/library-controller";
import type { Toast, ToastStore } from "./toast-store";
import type { WindowControls } from "./window-controls";

export interface ShellServices {
  readonly shell: app.ShellConfig;
  /** The course library (read-only), its readiness, and the reload signal. */
  readonly libraryController: LibraryController;
  readonly windowControls: WindowControls;
  readonly toasts: ToastStore;
}

const ServicesContext = createContext<ShellServices | null>(null);

export function ShellProvider(props: { services: ShellServices; children: ReactNode }) {
  return (
    <ServicesContext.Provider value={props.services}>{props.children}</ServicesContext.Provider>
  );
}

export function useServices(): ShellServices {
  const services = useContext(ServicesContext);
  if (!services) throw new Error("ShellProvider is missing");
  return services;
}

/** The live shell configuration (theme, layout, settings, issues). Re-renders on every change. */
export function useShellState(): app.ShellState {
  const { shell } = useServices();
  return useSyncExternalStore(
    (listener) => shell.subscribe(listener),
    () => shell.state,
  );
}

export function useToasts(): readonly Toast[] {
  const { toasts } = useServices();
  return useSyncExternalStore(toasts.subscribe, () => toasts.toasts);
}
