import type { ports } from "@questify/core";
import { invoke } from "@tauri-apps/api/core";
import { formatLogLine } from "../userspace/log-format";

export interface HostLogger extends ports.Logger {
  /** Changes how much is logged (from config.toml). */
  setLevel(level: "debug" | "info" | "warn" | "error"): Promise<void>;
}

/**
 * Core `Logger` port over the host's log file. Logging never throws and never waits: a failed log
 * call is dropped, because there is nowhere safer to report it.
 */
export function createTauriLogger(): HostLogger {
  const send = (level: string) => (message: string, fields?: ports.LogFields) => {
    invoke("log_write", { level, message: formatLogLine(message, fields) }).catch(() => undefined);
  };
  return {
    debug: send("debug"),
    info: send("info"),
    warn: send("warn"),
    error: send("error"),
    async setLevel(level) {
      await invoke("log_set_level", { level });
    },
  };
}
