import {
  ConfigSchema,
  parseConfigFile,
  serializeConfigFile,
  type AIConfig,
  type Config,
} from "../formats/config";
import type { ConfigStore } from "../ports/config-store";

export interface ConfigIssue {
  readonly file: "config.toml";
  readonly severity: "error";
  readonly message: string;
}

export interface AppConfigState {
  readonly ready: boolean;
  readonly config: Config;
  readonly issues: readonly ConfigIssue[];
}

export interface AppConfigDeps {
  readonly store: ConfigStore;
  /** The commented config.toml the app ships; written on first run, never over the user's file. */
  readonly defaultText: string;
}

/**
 * Loads config.toml once at startup. A missing file gets the shipped default; a broken file falls
 * back to defaults and reports a plain-language issue (the file itself is never rewritten).
 */
export class AppConfig {
  readonly #deps: AppConfigDeps;
  readonly #listeners = new Set<() => void>();
  #state: AppConfigState;

  constructor(deps: AppConfigDeps) {
    this.#deps = deps;
    const shipped = parseConfigFile(deps.defaultText);
    if (!shipped.ok) {
      throw new Error(`The shipped config.toml is invalid: ${shipped.errors.join("; ")}`);
    }
    this.#state = { ready: false, config: shipped.value, issues: [] };
  }

  get state(): AppConfigState {
    return this.#state;
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  async load(): Promise<void> {
    const { store, defaultText } = this.#deps;
    await store.ensureDefault(defaultText);
    const text = (await store.read()) ?? defaultText;
    const parsed = parseConfigFile(text);
    this.#state = parsed.ok
      ? { ready: true, config: parsed.value, issues: [] }
      : {
          ready: true,
          config: this.#state.config,
          issues: parsed.errors.map((message) => ({
            file: "config.toml" as const,
            severity: "error" as const,
            message,
          })),
        };
    for (const listener of [...this.#listeners]) listener();
  }

  async updateAI(patch: Partial<AIConfig>): Promise<void> {
    const updatedAi = { ...this.#state.config.ai, ...patch };
    const updatedConfig: Config = { ...this.#state.config, ai: updatedAi };
    await this.#write(updatedConfig);
  }

  /** Sets (or clears, with `undefined`) the default distro for the `linux` target. */
  async setLinuxDistro(distro: string | undefined): Promise<void> {
    const linux = { ...this.#state.config.targets.linux };
    if (distro === undefined) {
      delete linux.distro;
    } else {
      linux.distro = distro;
    }
    await this.#write({ ...this.#state.config, targets: { ...this.#state.config.targets, linux } });
  }

  /** Sets (or clears) the per-course distro override for the `linux` target. */
  async setCourseDistro(course: string, distro: string | undefined): Promise<void> {
    const linux = { ...this.#state.config.targets.linux };
    // Rebuilt rather than `delete`d: no dynamic delete, and an empty table disappears.
    const courses = Object.fromEntries(
      Object.entries(linux.courses ?? {}).filter(([name]) => name !== course),
    );
    if (distro !== undefined) {
      courses[course] = distro;
    }
    linux.courses = Object.keys(courses).length > 0 ? courses : undefined;
    await this.#write({ ...this.#state.config, targets: { ...this.#state.config.targets, linux } });
  }

  /** Validates, writes to disk and publishes one config change (every mutation funnels here). */
  async #write(updatedConfig: Config): Promise<void> {
    const validated = ConfigSchema.safeParse(updatedConfig);
    if (!validated.success) {
      throw new Error(`Invalid config: ${validated.error.message}`);
    }
    const tomlText = serializeConfigFile(validated.data);
    if (this.#deps.store.write) {
      await this.#deps.store.write(tomlText);
    }
    this.#state = { ...this.#state, config: validated.data, issues: [] };
    for (const listener of [...this.#listeners]) listener();
  }
}
