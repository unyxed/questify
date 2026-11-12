/**
 * Runner presets (docs/spec/test-runner.md): the command and environment a lesson gets when it names
 * a `preset` instead of spelling out a `command`. Only presets whose flags have been verified
 * against the tool are listed; the others arrive with a fixture test each (M2 spec note).
 */
const PRESET_COMMANDS: Readonly<Record<string, readonly string[]>> = {
  "python-pytest": ["python", "-m", "pytest", "-q", "--junitxml={results}"],
};

export interface RunSettings {
  readonly preset?: string | undefined;
  readonly language?: string | undefined;
  readonly command?: readonly string[] | undefined;
}

/** The lesson's own command, else its preset's. Null when neither is usable (unknown preset). */
export function resolveRunCommand(run: RunSettings): readonly string[] | null {
  if (run.command !== undefined && run.command.length > 0) return run.command;
  if (run.preset !== undefined) return PRESET_COMMANDS[run.preset] ?? null;
  return null;
}

/** Language-level determinism seeds (spec "Determinism"); `QUESTIFY_SEED` is set by the adapters. */
export function presetEnv(run: RunSettings): Readonly<Record<string, string>> {
  return run.preset === "python-pytest" || run.language === "python" ? { PYTHONHASHSEED: "0" } : {};
}
