import { getCurrentWindow } from "@tauri-apps/api/window";
import type { WindowControls } from "../shell/window-controls";

export function createTauriWindowControls(): WindowControls {
  const win = getCurrentWindow();
  return {
    minimize: () => win.minimize(),
    toggleMaximize: () => win.toggleMaximize(),
    close: () => win.close(),
    isMaximized: () => win.isMaximized(),
    onMaximizedChange: (callback) =>
      win.onResized(() => {
        void win.isMaximized().then(callback);
      }),
  };
}
