export type LogFields = Readonly<Record<string, string | number | boolean>>;

/**
 * Application logging (file + later a debug panel). Never throws and never blocks the caller.
 * App code uses this instead of `console` (AGENTS.md).
 */
export interface Logger {
  debug(message: string, fields?: LogFields): void;
  info(message: string, fields?: LogFields): void;
  warn(message: string, fields?: LogFields): void;
  error(message: string, fields?: LogFields): void;
}
