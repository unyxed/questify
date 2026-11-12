import type { LogFields, Logger } from "../ports/logger";

export interface LogEntry {
  readonly level: "debug" | "info" | "warn" | "error";
  readonly message: string;
  readonly fields: LogFields | undefined;
}

export interface RecordingLogger extends Logger {
  readonly entries: readonly LogEntry[];
}

/** Logger that keeps what it was given, so tests can assert on it. */
export function createRecordingLogger(): RecordingLogger {
  const entries: LogEntry[] = [];
  const add =
    (level: LogEntry["level"]) =>
    (message: string, fields?: LogFields): void => {
      entries.push({ level, message, fields });
    };
  return {
    entries,
    debug: add("debug"),
    info: add("info"),
    warn: add("warn"),
    error: add("error"),
  };
}
