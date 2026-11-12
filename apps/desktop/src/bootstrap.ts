import { app } from "@questify/core";
import { createElement, type ReactElement } from "react";
import { createTauriUserSpace } from "./adapters/tauri-user-space";
import { createTauriWindowControls } from "./adapters/tauri-window";
import { ShellProvider, type ShellServices } from "./shell/context";
import { known } from "./shell/registry";
import { Shell } from "./shell/shell";
import { ToastStore } from "./shell/toast-store";
import { bindDocument, currentOsScheme } from "./theme/bind-document";
import { shippedDefaults } from "./userspace/defaults";

/**
 * Composition root: the only place where host adapters are wired into core services.
 * The shipped default theme is painted synchronously (no flash); the owner's files load right after.
 */
export function bootstrap(): ReactElement {
  const toasts = new ToastStore();
  const shell = new app.ShellConfig({
    userSpace: createTauriUserSpace(),
    defaults: shippedDefaults,
    known,
  });
  bindDocument(shell);

  shell.start(currentOsScheme()).catch((error: unknown) => {
    toasts.push({
      severity: "error",
      title: "Could not load your settings",
      message:
        error instanceof Error
          ? `${error.message}. The built-in look is being used.`
          : "The built-in look is being used.",
    });
  });

  const services: ShellServices = {
    shell,
    windowControls: createTauriWindowControls(),
    toasts,
  };
  return createElement(ShellProvider, { services, children: createElement(Shell) });
}
