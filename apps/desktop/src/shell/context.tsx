import type { app, domain } from "@questify/core";
import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import type { PetStateView, PetStore } from "./pet-store";
import type { AdaptiveDegradation, DegradationState, Scheduler } from "../motion";
import type { LibraryController } from "../screens/library/library-controller";
import type { Diagnostics } from "./diagnostics";
import type { Targets } from "./targets";
import type { Toast, ToastStore } from "./toast-store";
import type { WindowControls } from "./window-controls";

export interface ShellServices {
  readonly shell: app.ShellConfig;
  /** The course library (read-only), its readiness, and the reload signal. */
  readonly libraryController: LibraryController;
  readonly windowControls: WindowControls;
  readonly toasts: ToastStore;
  /** Opens a lesson workspace, saves its files, runs its tests, opens it in Zed (M2.4). */
  readonly lessonSession: app.LessonSession;
  /** XP, level, streak and lesson status from the event log; records finished runs (M3.4). */
  readonly progress: app.Progress;
  /** Hint unlocks, cost previews and solution reveal (M5.1). */
  readonly hintService: app.HintService;
  /** App config from config.toml (M0.5, M5.6). */
  readonly appConfig: app.AppConfig;
  /** Host diagnostics, logs, and system folders (M5.6). */
  readonly diagnostics: Diagnostics;
  /**
   * The `linux` execution target: distros, keep-alive, health checks (M2.5). Optional like
   * `degradation`: tests that never touch a Linux lesson omit it.
   */
  readonly targets?: Targets;
  /** The one animation loop of the window (idle means no loop). */
  readonly scheduler: Scheduler;
  /** Adaptive motion degradation monitor (M7.4). */
  readonly degradation?: AdaptiveDegradation;
  /** Reactive state of the companion pet (M7.2, M7.3). */
  readonly petStore: PetStore;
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

/** The current progress projection. Re-renders when a run changes it. */
export function useProgress(): domain.ProgressSnapshot {
  const { progress } = useServices();
  return useSyncExternalStore(progress.subscribe, () => progress.snapshot);
}

/** The live app configuration (config.toml). Re-renders when config changes. */
export function useAppConfig(): app.AppConfigState {
  const { appConfig } = useServices();
  return useSyncExternalStore(
    (listener) => appConfig.subscribe(listener),
    () => appConfig.state,
  );
}

export function useDiagnostics(): Diagnostics {
  return useServices().diagnostics;
}

/** The live companion pet state (state, speech, particles). Re-renders on pet reactions. */
export function usePetState(): PetStateView {
  const { petStore } = useServices();
  return useSyncExternalStore(petStore.subscribe, () => petStore.state);
}

const DEFAULT_DEGRADATION: DegradationState = {
  tier: 0,
  glassAllowed: true,
  particleDensity: 1.0,
  fpsCap: 60,
  videoPlaying: false,
  effectiveParticleDensity: 1.0,
};

/** The live adaptive degradation state (tier, glass, particle density, fps cap). */
export function useDegradationState(): DegradationState {
  const { degradation } = useServices();
  return useSyncExternalStore(
    (listener) => degradation?.subscribe(listener) ?? (() => {}),
    () => degradation?.state ?? DEFAULT_DEGRADATION,
  );
}
