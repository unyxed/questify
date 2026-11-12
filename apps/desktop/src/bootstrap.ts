import { app } from "@questify/core";
import { createElement, type ReactElement } from "react";
import { createTauriConfigStore } from "./adapters/tauri-config-store";
import { createTauriLogger } from "./adapters/tauri-logger";
import { createTauriUserSpace } from "./adapters/tauri-user-space";
import { createTauriWindowControls } from "./adapters/tauri-window";
import { ShellProvider, type ShellServices } from "./shell/context";
import { known } from "./shell/registry";
import { Shell } from "./shell/shell";
import { ToastStore } from "./shell/toast-store";
import { bindDocument, currentOsScheme } from "./theme/bind-document";
import { shippedConfigToml, shippedDefaults } from "./userspace/defaults";
import { createIssueLogger } from "./userspace/log-format";

/**
 * Composition root: the only place where host adapters are wired into core services.
 * The shipped default theme is painted synchronously (no flash); the owner's files load right after.
 */
export function bootstrap(): ReactElement {
  const toasts = new ToastStore();
  const logger = createTauriLogger();
  logger.info("interface started");

  // config.toml: loaded once at startup; its log level applies as soon as it is known.
  const appConfig = new app.AppConfig({
    store: createTauriConfigStore(),
    defaultText: shippedConfigToml,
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
  });
  appConfig.load().catch((error: unknown) => {
    logger.error(
      `could not read config.toml: ${error instanceof Error ? error.message : "unknown"}`,
    );
  });

  // Look and layout: themes, layouts and settings from the owner's files.
  const shell = new app.ShellConfig({
    userSpace: createTauriUserSpace(),
    defaults: shippedDefaults,
    known,
  });
  bindDocument(shell);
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

  const services: ShellServices = {
    shell,
    windowControls: createTauriWindowControls(),
    toasts,
  };
  return createElement(ShellProvider, { services, children: createElement(Shell) });
}
