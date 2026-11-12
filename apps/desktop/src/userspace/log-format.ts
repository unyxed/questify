import type { ports } from "@questify/core";

const needsQuotes = /[\s"=]/;

/** One log line from a message and fields: `message key=value key2="a b"`. */
export function formatLogLine(message: string, fields?: ports.LogFields): string {
  if (!fields) return message;
  const pairs = Object.entries(fields).map(([key, value]) => {
    const text = String(value);
    return `${key}=${needsQuotes.test(text) ? JSON.stringify(text) : text}`;
  });
  return pairs.length > 0 ? `${message} ${pairs.join(" ")}` : message;
}

export interface LoggableIssue {
  readonly file: string;
  readonly severity: "error" | "warning";
  readonly message: string;
}

/**
 * Returns a function to call with the current list of config problems. It logs each problem once
 * when it appears, and a note when it is fixed, so the log tells the same story as the toasts.
 */
export function createIssueLogger(
  logger: ports.Logger,
): (issues: readonly LoggableIssue[]) => void {
  let known = new Map<string, LoggableIssue>();
  return (issues) => {
    const current = new Map(issues.map((i) => [`${i.file}|${i.message}`, i]));
    for (const [key, issue] of current) {
      if (known.has(key)) continue;
      const line = `${issue.file}: ${issue.message}`;
      if (issue.severity === "error") logger.error(line);
      else logger.warn(line);
    }
    for (const [key, issue] of known) {
      if (!current.has(key)) logger.info(`${issue.file}: fixed (was: ${issue.message})`);
    }
    known = current;
  };
}
