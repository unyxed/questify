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
