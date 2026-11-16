import { app } from "@questify/core";
import { createElement, type ReactElement } from "react";
import { createLocalDayOf, createSystemClock } from "./adapters/system-clock";
import { createTauriAIProvider } from "./adapters/tauri-ai-provider";
import { createTauriConfigStore } from "./adapters/tauri-config-store";
import { createTauriCourseRepo } from "./adapters/tauri-course-repo";
import { createTauriDiagnostics } from "./adapters/tauri-diagnostics";
import { createTauriEventStore } from "./adapters/tauri-event-store";
import { createTauriLogger } from "./adapters/tauri-logger";
import { createTauriOpener } from "./adapters/tauri-opener";
import type { DistroOf } from "./adapters/tauri-test-runner";
import { createTauriTestRunner } from "./adapters/tauri-test-runner";
import { createTauriUserSpace } from "./adapters/tauri-user-space";
import { createTauriTargets } from "./adapters/tauri-targets";
import { createTauriWindowControls } from "./adapters/tauri-window";
import { createTauriWorkspace } from "./adapters/tauri-workspace";
import { AdaptiveDegradation, browserFrames, createScheduler } from "./motion";
import { PetStore } from "./shell/pet-store";
import { LibraryController } from "./screens/library/library-controller";
import { ShellProvider, type ShellServices } from "./shell/context";
import { known } from "./shell/registry";
import { Shell } from "./shell/shell";
import { ToastStore } from "./shell/toast-store";
import { bindDocument, currentOsScheme } from "./theme/bind-document";
import { shippedConfigToml, shippedDefaults } from "./userspace/defaults";
import { createIssueLogger } from "./userspace/log-format";

/**
 * Composition root: the only place where host adapters are wired into core services.
 * The shipped default theme is painted synchronously (no flash); the user's files load right after.
 */
export function bootstrap(): ReactElement {
  const toasts = new ToastStore();
  const logger = createTauriLogger();
  logger.info("interface started");

  // Progress: the event log (SQLite in the host) is read once at start; screens show it live.
  const clock = createSystemClock();
  const progress = new app.Progress({
    log: new app.EventLog({ store: createTauriEventStore(), clock, logger }),
    clock,
    dayOf: createLocalDayOf(),
    logger,
  });
  progress.load().catch((error: unknown) => {
    const detail = error instanceof Error ? error.message : "unknown error";
    logger.error(`could not read your progress: ${detail}`);
    toasts.push({
      severity: "error",
      title: "Could not load your progress",
      message: `${detail}. XP and streak start from zero until this is fixed; nothing was deleted.`,
    });
  });

  const hintService = new app.HintService(progress);

  // config.toml: loaded once at startup; its log level applies as soon as it is known.
  const appConfig = new app.AppConfig({
    store: createTauriConfigStore(),
    defaultText: shippedConfigToml,
  });
  // The course library: roots come from config.toml; the screens wait for `libraryReady`.
  const courseRepo = createTauriCourseRepo();
  const library = new app.CourseLibrary({ repo: courseRepo });

  // The distro for a `linux` lesson: the course's override, else the default (read live, so a
  // change in Settings > Targets applies without a restart). `host` lessons get none.
  const distroOf: DistroOf = (course, target) => {
    if (target !== "linux") return undefined;
    const linux = appConfig.state.config.targets.linux;
    const byCourse = course === undefined ? undefined : linux.courses?.[course];
    return byCourse ?? linux.distro;
  };

  let markLibraryReady: () => void = () => undefined;
  const libraryReady = new Promise<void>((resolve) => {
    markLibraryReady = resolve;
  });

  const logConfigIssues = createIssueLogger(logger);
  appConfig.subscribe(() => {
    const { config, issues } = appConfig.state;
    logConfigIssues(issues);
    for (const issue of issues) {
      toasts.push({
        severity: "error",
        title: issue.file,
        message: `${issue.message}. Using the built-in defaults.`,
      });
    }
    logger.setLevel(config.logging.level).catch(() => undefined);
    const aiProvider = config.ai.provider;
    if (aiProvider !== "none") {
      hintService.setProvider(
        createTauriAIProvider(aiProvider, {
          openaiConfig: config.ai.openai_compat_http,
          anthropicConfig: config.ai.anthropic_http,
          timeoutSeconds: config.ai.timeout_seconds,
        }),
      );
      logger.info(`ai: configured provider ${aiProvider}`);
    } else {
      hintService.setProvider(null);
    }
    courseRepo
      .setRoots(config.library.roots)
      .then(() => library.listCourses())
      .then((listing) => {
        const broken = listing.filter((c) => c.problems.length > 0).length;
        logger.info(
          `library: ${String(listing.length)} courses (${listing.map((c) => c.folder).join(", ")}), ${String(broken)} with problems`,
        );
      })
      .catch((error: unknown) => {
        logger.error(
          `could not read the course library: ${error instanceof Error ? error.message : "unknown"}`,
        );
      })
      .finally(markLibraryReady);
  });
  appConfig.load().catch((error: unknown) => {
    markLibraryReady();
    logger.error(
      `could not read config.toml: ${error instanceof Error ? error.message : "unknown"}`,
    );
  });

  // Look and layout: themes, layouts and settings from the user's files.
  const degradation = new AdaptiveDegradation();
  const shell = new app.ShellConfig({
    userSpace: createTauriUserSpace(),
    defaults: shippedDefaults,
    known,
  });
  bindDocument(shell, degradation);
  const logShellIssues = createIssueLogger(logger);
  shell.subscribe(() => {
    logShellIssues(shell.state.issues);
  });

  shell.start(currentOsScheme()).catch((error: unknown) => {
    const detail = error instanceof Error ? error.message : "unknown error";
    logger.error(`could not load your settings: ${detail}`);
    toasts.push({
      severity: "error",
      title: "Could not load your settings",
      message: `${detail}. The built-in look is being used.`,
    });
  });

  const scheduler = createScheduler(browserFrames, degradation);
  const petStore = new PetStore({ scheduler });

  let prevLevel = progress.snapshot.level;
  let prevStreak = progress.snapshot.streak.current;
  progress.subscribe(() => {
    const snap = progress.snapshot;
    const currentStreak = snap.streak.current;
    if (snap.level > prevLevel) {
      petStore.dispatch({ type: "level_up", level: snap.level });
    } else if (
      currentStreak > prevStreak &&
      (currentStreak === 7 || currentStreak === 30 || currentStreak === 100)
    ) {
      petStore.dispatch({ type: "streak_milestone", days: currentStreak });
    }
    prevLevel = snap.level;
    prevStreak = currentStreak;
  });

  const services: ShellServices = {
    shell,
    libraryController: new LibraryController(
      library,
      libraryReady,
      () => appConfig.state.config.library.roots,
    ),
    windowControls: createTauriWindowControls(),
    toasts,
    lessonSession: new app.LessonSession({
      repo: courseRepo,
      workspace: createTauriWorkspace(distroOf),
      runner: createTauriTestRunner(distroOf),
      opener: createTauriOpener(distroOf),
    }),
    progress,
    hintService,
    appConfig,
    diagnostics: createTauriDiagnostics(),
    targets: createTauriTargets(),
    scheduler,
    degradation,
    petStore,
  };
  return createElement(ShellProvider, { services, children: createElement(Shell) });
}
