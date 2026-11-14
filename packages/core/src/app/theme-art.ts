import { resolveArtScrim } from "../domain/art-scrim";
import { ThemeAssetRefusedError } from "../domain/errors";
import type { ThemeColors } from "../domain/theme-contrast";
import type { ThemeFile } from "../formats/theme";
import type { UserSpace } from "../ports/user-space";

export type ArtSlotName = "portrait" | "card" | "background";
const SLOTS: readonly ArtSlotName[] = ["portrait", "card", "background"];

/** One art slot ready to paint: the image bytes, its alt text and the scrim to lay over it. */
export interface ResolvedArtSlot {
  readonly file: string;
  readonly alt: string;
  readonly bytes: Uint8Array;
  /** Effective scrim opacity 0 to 1 (the theme's, raised to keep text readable; ADR 0016 point 6). */
  readonly scrim: number;
}

/** Only slots whose image loaded are present; an empty slot shows nothing. */
export type ResolvedArt = { readonly [K in ArtSlotName]?: ResolvedArtSlot };

export interface ArtIssue {
  readonly file: string;
  readonly severity: "error" | "warning";
  readonly message: string;
}

/**
 * Loads the images of a theme's art slots. A missing or refused image leaves its slot empty and
 * adds a plain-language issue naming the file; the other slots and the rest of the theme still apply.
 */
export async function loadThemeArt(
  userSpace: UserSpace,
  themeName: string,
  art: ThemeFile["art"],
  colors: Pick<ThemeColors, "text" | "surface">,
  /** Art of the same theme from the last load, still valid: its bytes are reused, not re-read. */
  previous?: ResolvedArt,
): Promise<{ readonly art: ResolvedArt; readonly issues: readonly ArtIssue[] }> {
  const resolved: { -readonly [K in ArtSlotName]?: ResolvedArtSlot } = {};
  const issues: ArtIssue[] = [];
  for (const slot of SLOTS) {
    const spec = art?.[slot];
    if (spec === undefined) continue;
    const file = `themes/${themeName}/assets/${spec.file}`;
    try {
      const before = previous?.[slot];
      const bytes =
        before !== undefined && before.file === spec.file
          ? before.bytes
          : await userSpace.readAsset(themeName, spec.file);
      if (bytes === null) {
        issues.push({
          file,
          severity: "error",
          message: `the ${slot} image "${spec.file}" was not found in the theme's assets folder; showing no ${slot} image`,
        });
        continue;
      }
      const scrim = resolveArtScrim({
        text: colors.text,
        scrimColor: colors.surface,
        requested: spec.scrim,
      });
      if (scrim.raised) {
        issues.push({
          file,
          severity: "warning",
          message: `the ${slot} scrim ${String(spec.scrim)} is too low to keep text readable over any image; using ${scrim.opacity.toFixed(2)} (the file is unchanged)`,
        });
      }
      resolved[slot] =
        before !== undefined &&
        before.bytes === bytes &&
        before.alt === spec.alt &&
        before.scrim === scrim.opacity
          ? before
          : { file: spec.file, alt: spec.alt, bytes, scrim: scrim.opacity };
    } catch (e) {
      const why =
        e instanceof ThemeAssetRefusedError
          ? e.message
          : `the ${slot} image "${spec.file}" could not be read`;
      issues.push({ file, severity: "error", message: `${why}; showing no ${slot} image` });
    }
  }
  return { art: resolved, issues };
}

/**
 * Loads theme art and keeps the previous slots (same bytes identity) while the theme and its files are
 * unchanged, so a settings-only reload does not re-read or re-create images. A theme-kind change event
 * for the theme (its json or its assets folder) forces a fresh read.
 */
export class ThemeArtLoader {
  #theme: string | undefined;
  readonly #changed = new Set<string>();

  markChanged(themeName: string): void {
    this.#changed.add(themeName);
  }

  load(
    userSpace: UserSpace,
    themeName: string,
    art: ThemeFile["art"],
    colors: Pick<ThemeColors, "text" | "surface">,
    current: ResolvedArt,
  ) {
    const reuse = this.#theme === themeName && !this.#changed.has(themeName);
    this.#changed.delete(themeName);
    this.#theme = themeName;
    return loadThemeArt(userSpace, themeName, art, colors, reuse ? current : undefined);
  }
}
