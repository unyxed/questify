import { ShippedDefaultsInvalidError, SettingsFileUnreadableError } from "../domain/errors";
import { layoutIssues, parseLayoutFile, type KnownIds, type LayoutFile } from "../formats/layout";
import type { ParseResult } from "../formats/parse";
import { parseSettingsFile, type Settings } from "../formats/settings";
import { parseThemeFile, type ThemeFile } from "../formats/theme";
import type { DefaultFile, UserSpace, UserSpaceKind } from "../ports/user-space";
import { resolveTheme, type ResolvedTheme } from "./resolve-theme";
import { ThemeArtLoader, type ResolvedArt } from "./theme-art";

export type { ResolvedTheme } from "./resolve-theme";
export type { ArtSlotName, ResolvedArt, ResolvedArtSlot } from "./theme-art";

export type Scheme = "light" | "dark";

/** Files the app ships. They are copied to user space on first run and used as the last resort. */
export interface ShellDefaults {
  readonly settings: string;
  readonly themes: Readonly<Record<string, string>>;
  /** Images of folder-form themes: theme name to (file name to base64). */
  readonly themeAssets?: Readonly<Record<string, Readonly<Record<string, string>>>>;
  readonly layouts: Readonly<Record<string, string>>;
}

export interface ShellIssue {
  /** Path inside the config folder, e.g. "themes/default-dark.json". */
  readonly file: string;
  readonly severity: "error" | "warning";
  readonly message: string;
}

export interface ShellState {
  readonly ready: boolean;
  readonly settings: Settings;
  readonly theme: ResolvedTheme;
  /** Images of the active theme's art slots (ADR 0016); a slot whose image failed is absent. */
  readonly art: ResolvedArt;
  readonly layoutName: string;
  readonly layout: LayoutFile;
  /** Current problems, rebuilt on every reload. Empty when everything is fine. */
  readonly issues: readonly ShellIssue[];
}

export interface ShellConfigDeps {
  readonly userSpace: UserSpace;
  readonly defaults: ShellDefaults;
  readonly known: KnownIds;
}

export type SettingsPatch = Partial<
  Pick<Settings, "theme" | "themes" | "layout" | "reduceMotion" | "glass">
> & {
  /** Merged into the editor settings key by key, so turning Vim on keeps the caret choice. */
  readonly editor?: Partial<Settings["editor"]>;
};

const DEFAULT_THEME_NAMES: Record<Scheme, string> = {
  light: "default-light",
  dark: "default-dark",
};
const DEFAULT_LAYOUT_NAME = "study";
const FILE_DIR: Record<UserSpaceKind, string> = {
  settings: "",
  theme: "themes/",
  layout: "layouts/",
};

const fileLabel = (kind: UserSpaceKind, name: string) =>
  kind === "settings" ? "settings.json" : `${FILE_DIR[kind]}${name}.json`;

function mustParse<T>(file: string, result: ParseResult<T>): T {
  if (!result.ok) throw new ShippedDefaultsInvalidError(file, result.errors);
  return result.value;
}

/**
 * Loads the user's settings, theme and layout files and keeps the app on the last good version.
 * Pipeline per reload: read, validate, stage, swap. A broken file never replaces a good one; it is
 * reported in `state.issues` and fixed files clear their issue on the next reload.
 */
export class ShellConfig {
  readonly #deps: ShellConfigDeps;
  readonly #listeners = new Set<() => void>();
  #queue: Promise<void> = Promise.resolve();
  #unwatch: (() => void) | undefined;
  #disposed = false;
  #os: Scheme = "dark";
  #themeLoaded = false;
  readonly #artLoader = new ThemeArtLoader();
  #layoutLoaded = false;
  #state: ShellState;

  constructor(deps: ShellConfigDeps) {
    this.#deps = deps;
    const settings = mustParse("settings", parseSettingsFile(deps.defaults.settings));
    const theme = resolveTheme(
      DEFAULT_THEME_NAMES.dark,
      this.#shippedTheme(DEFAULT_THEME_NAMES.dark),
    );
    const layout = mustParse("layouts/study.json", parseLayoutFile(this.#shippedLayoutText()));
    this.#state = {
      ready: false,
      settings,
      theme: theme.theme,
      art: {},
      layoutName: DEFAULT_LAYOUT_NAME,
      layout,
      issues: [],
    };
  }

  get state(): ShellState {
    return this.#state;
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  /** Writes missing defaults, loads everything, and starts following file changes. */
  async start(osScheme: Scheme): Promise<void> {
    this.#os = osScheme;
    const { defaults, userSpace } = this.#deps;
    const files: DefaultFile[] = [
      { kind: "settings", name: "settings", content: defaults.settings },
      ...Object.entries(defaults.themes).map(([name, content]) => {
        const assets = Object.entries(defaults.themeAssets?.[name] ?? {}).map(([file, base64]) => ({
          file,
          base64,
        }));
        return { kind: "theme" as const, name, content, ...(assets.length > 0 ? { assets } : {}) };
      }),
      ...Object.entries(defaults.layouts).map(([name, content]) => ({
        kind: "layout" as const,
        name,
        content,
      })),
    ];
    await userSpace.ensureDefaults(files);
    await this.#enqueue();
    this.#unwatch = await userSpace.watch((change) => {
      if (this.#disposed) return undefined;
      if (change.kind === "theme") this.#artLoader.markChanged(change.name);
      return this.#enqueue();
    });
  }

  /** The OS switched between light and dark. Only matters while the theme setting is "system". */
  async setOsScheme(scheme: Scheme): Promise<void> {
    this.#os = scheme;
    await this.#enqueue();
  }

  /** Changes settings.json (merging into what the user wrote) and reloads. */
  async updateSettings(patch: SettingsPatch): Promise<void> {
    const text = (await this.#deps.userSpace.read("settings", "settings")) ?? "{}";
    let current: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(text);
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error();
      current = parsed as Record<string, unknown>;
    } catch {
      throw new SettingsFileUnreadableError();
    }
    const { editor, ...rest } = patch;
    const merged: Record<string, unknown> = { ...current, ...rest };
    if (editor !== undefined) {
      const before = current["editor"];
      merged["editor"] = {
        ...(typeof before === "object" && before !== null && !Array.isArray(before) ? before : {}),
        ...editor,
      };
    }
    await this.#deps.userSpace.write(
      "settings",
      "settings",
      `${JSON.stringify(merged, null, 2)}\n`,
    );
    await this.#enqueue();
  }

  dispose(): void {
    this.#disposed = true;
    this.#unwatch?.();
    this.#unwatch = undefined;
    this.#listeners.clear();
  }

  #enqueue(): Promise<void> {
    this.#queue = this.#queue.then(() => (this.#disposed ? undefined : this.#reload()));
    return this.#queue;
  }

  #shippedTheme(name: string): ThemeFile {
    const text = this.#deps.defaults.themes[name];
    return mustParse(`themes/${name}.json`, parseThemeFile(text ?? ""));
  }

  #shippedLayoutText(): string {
    return this.#deps.defaults.layouts[DEFAULT_LAYOUT_NAME] ?? "";
  }

  async #reload(): Promise<void> {
    const { userSpace, known } = this.#deps;
    const issues: ShellIssue[] = [];
    const problem = (kind: UserSpaceKind, name: string, errors: readonly string[]) => {
      for (const message of errors) {
        issues.push({ file: fileLabel(kind, name), severity: "error", message });
      }
    };

    // 1. settings
    let settings = this.#state.settings;
    const settingsText = await userSpace.read("settings", "settings");
    if (settingsText !== null) {
      const parsed = parseSettingsFile(settingsText);
      if (parsed.ok) settings = parsed.value;
      else problem("settings", "settings", parsed.errors);
    }

    // 2. theme
    const scheme: Scheme = settings.theme === "system" ? this.#os : settings.theme;
    const themeName = settings.themes[scheme];
    let theme = this.#themeLoaded ? this.#state.theme : this.#fallbackTheme(scheme);
    let art = this.#state.art;
    const themeText = await userSpace.read("theme", themeName);
    if (themeText === null) {
      problem("theme", themeName, [`theme "${themeName}" was not found; keeping "${theme.name}"`]);
    } else {
      const parsed = parseThemeFile(themeText);
      if (parsed.ok) {
        const resolved = resolveTheme(themeName, parsed.value);
        theme = resolved.theme;
        const loaded = await this.#artLoader.load(
          userSpace,
          themeName,
          parsed.value.art,
          theme.colors,
          art,
        );
        art = loaded.art;
        issues.push(...loaded.issues);
        this.#themeLoaded = true;
        // Glass warnings are about a feature the user may have switched off: only show them while it is on.
        const shown =
          settings.glass === "off"
            ? resolved.warnings
            : [...resolved.warnings, ...resolved.glassWarnings];
        for (const message of shown) {
          issues.push({ file: fileLabel("theme", themeName), severity: "warning", message });
        }
      } else {
        problem("theme", themeName, parsed.errors);
      }
    }

    // 3. layout
    let layout = this.#state.layout;
    let layoutName = this.#state.layoutName;
    const wantedLayout = settings.layout;
    const layoutText = await userSpace.read("layout", wantedLayout);
    if (layoutText === null) {
      problem("layout", wantedLayout, [
        `layout "${wantedLayout}" was not found; keeping "${layoutName}"`,
      ]);
    } else {
      const parsed = parseLayoutFile(layoutText);
      if (!parsed.ok) {
        problem("layout", wantedLayout, parsed.errors);
      } else {
        const semantic = layoutIssues(parsed.value, known);
        if (semantic.length > 0) {
          problem("layout", wantedLayout, semantic);
        } else {
          layout = parsed.value;
          layoutName = wantedLayout;
          this.#layoutLoaded = true;
        }
      }
    }
    if (!this.#layoutLoaded && issues.some((i) => i.file.startsWith("layouts/"))) {
      layout = mustParse("layouts/study.json", parseLayoutFile(this.#shippedLayoutText()));
      layoutName = DEFAULT_LAYOUT_NAME;
    }

    this.#state = { ready: true, settings, theme, art, layoutName, layout, issues };
    for (const listener of [...this.#listeners]) listener();
  }

  /** The shipped palette for a scheme, used until the user's chosen theme loads successfully. */
  #fallbackTheme(scheme: Scheme): ResolvedTheme {
    const name = DEFAULT_THEME_NAMES[scheme];
    return resolveTheme(name, this.#shippedTheme(name)).theme;
  }
}
