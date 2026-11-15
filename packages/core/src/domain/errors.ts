import type { ThemeAssetRefusalReason } from "./theme-assets";

/** Typed errors for the domain. The UI maps these to friendly toasts; it never shows stack traces. */

export class InvalidColorError extends Error {
  constructor(readonly value: string) {
    super(`Invalid color "${value}": expected #rgb or #rrggbb`);
    this.name = "InvalidColorError";
  }
}

/** The app's own shipped default files failed validation: a programming error, not a user error. */
export class ShippedDefaultsInvalidError extends Error {
  constructor(
    readonly file: string,
    readonly problems: readonly string[],
  ) {
    super(`Shipped default ${file} is invalid: ${problems.join("; ")}`);
    this.name = "ShippedDefaultsInvalidError";
  }
}

/** settings.json cannot be updated because it is not valid JSON; refusing avoids overwriting it. */
export class SettingsFileUnreadableError extends Error {
  constructor() {
    super("settings.json is not valid JSON; fix it by hand before changing settings from the app");
    this.name = "SettingsFileUnreadableError";
  }
}

/** One problem found while loading a file: which file, which field (if any), and what is wrong. */
export interface Problem {
  /** Path inside the course folder with `/` separators, e.g. `lessons/01-grow/lesson.toml`. */
  readonly file: string;
  /** Field path inside the file, e.g. `hints.0.tier`; null when the whole file is the problem. */
  readonly field: string | null;
  readonly message: string;
}

export function describeProblem(p: Problem): string {
  return `${p.file}${p.field === null ? "" : ` (${p.field})`}: ${p.message}`;
}

/** A lesson could not be loaded. `problems[0]` names the file and field to fix. */
export class LessonLoadError extends Error {
  constructor(readonly problems: readonly Problem[]) {
    super(problems.map(describeProblem).join("; "));
    this.name = "LessonLoadError";
  }
  get file(): string {
    return this.problems[0]?.file ?? "";
  }
  get field(): string | null {
    return this.problems[0]?.field ?? null;
  }
}

/** A course's course.toml is missing or invalid, so there is nothing sensible to show. */
export class CourseLoadError extends Error {
  constructor(
    readonly folder: string,
    readonly problems: readonly Problem[],
  ) {
    super(`Course "${folder}" cannot be loaded: ${problems.map(describeProblem).join("; ")}`);
    this.name = "CourseLoadError";
  }
}

export class CourseNotFoundError extends Error {
  constructor(readonly folder: string) {
    super(`No course folder named "${folder}" was found in the library`);
    this.name = "CourseNotFoundError";
  }
}

/** A CourseRepo adapter refused a path (outside the course folder) or a file (too large). */
export class RepoAccessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RepoAccessError";
  }
}

/** A test run request that cannot be run (bad command, unsafe file path, timeout out of range). */
export class RunRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RunRequestError";
  }
}

/** A test run was cancelled by the user before it finished. Not a failure: no report exists. */
export class RunCancelledError extends Error {
  constructor() {
    super("the test run was cancelled");
    this.name = "RunCancelledError";
  }
}

/** A hint request was refused because it violated hint rules (e.g. project lesson, skipped tier). */
export class HintRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HintRequestError";
  }
}

/** The app tried to record an event that does not match its schema: a programming error. */
export class InvalidEventError extends Error {
  constructor(
    readonly eventType: string,
    readonly problem: string,
  ) {
    super(`Cannot record ${eventType}: ${problem}`);
    this.name = "InvalidEventError";
  }
}

/**
 * Progress could not be read from the event log, so nothing was recorded. Recording on top of an
 * unread history could award a lesson twice, so the app refuses until the log can be read.
 */
export class ProgressUnavailableError extends Error {
  constructor(reason: string, options?: { cause?: unknown }) {
    super(
      `Your progress could not be read (${reason}), so nothing was recorded. Close and reopen the app; your history is not lost.`,
      options,
    );
    this.name = "ProgressUnavailableError";
  }
}

const REFUSAL_TEXT: Record<ThemeAssetRefusalReason, string> = {
  "bad-name": "the name is not a plain image file name",
  "too-large": "the file is larger than 2 MB",
  "too-many-files": "the theme has more than 16 image files",
  "wrong-type": "it is not a PNG, JPEG or WebP image",
  "too-big-dimensions": "it is wider or taller than 4096 pixels",
};

/** A theme image was refused by the asset rules (ADR 0016). The UI shows the slot empty and names the file. */
export class ThemeAssetRefusedError extends Error {
  constructor(
    readonly file: string,
    readonly reason: ThemeAssetRefusalReason,
  ) {
    super(`The theme image "${file}" was not used: ${REFUSAL_TEXT[reason]}`);
    this.name = "ThemeAssetRefusedError";
  }
}

/** An AI provider could not be reached (offline, missing CLI binary, invalid server address). */
export class ProviderUnavailableError extends Error {
  constructor(
    readonly provider: string,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(`AI provider "${provider}" is unavailable: ${message}`, options);
    this.name = "ProviderUnavailableError";
  }
}

/** An AI provider call timed out. */
export class ProviderTimeoutError extends Error {
  constructor(
    readonly provider: string,
    readonly timeoutSeconds: number,
  ) {
    super(`AI provider "${provider}" timed out after ${String(timeoutSeconds)} seconds`);
    this.name = "ProviderTimeoutError";
  }
}

/** The AI model refused the request. */
export class ProviderRefusedError extends Error {
  constructor(
    readonly provider: string,
    message: string,
  ) {
    super(`AI provider "${provider}" refused the request: ${message}`);
    this.name = "ProviderRefusedError";
  }
}

/** The AI provider returned malformed or unparseable output. */
export class ProviderBadOutputError extends Error {
  constructor(
    readonly provider: string,
    message: string,
  ) {
    super(`AI provider "${provider}" returned invalid output: ${message}`);
    this.name = "ProviderBadOutputError";
  }
}
