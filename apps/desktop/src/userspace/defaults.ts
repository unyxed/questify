import type { app } from "@questify/core";
import configToml from "./defaults/config.toml?raw";
import settings from "./defaults/settings.json?raw";
import darkTheme from "./defaults/themes/default-dark.json?raw";
import lightTheme from "./defaults/themes/default-light.json?raw";
import glassDarkTheme from "./defaults/themes/glass-dark.json?raw";
import glassLightTheme from "./defaults/themes/glass-light.json?raw";
import studioDarkTheme from "./defaults/themes/studio-dark/theme.json?raw";
import studioDarkPortrait from "./defaults/themes/studio-dark/portrait.png.b64?raw";
import focusLayout from "./defaults/layouts/focus.json?raw";
import studyLayout from "./defaults/layouts/study.json?raw";

/** The commented config.toml written on first run (never over the user's file). */
export const shippedConfigToml: string = configToml;

/**
 * The shipped look, as ordinary files. They are copied to the config folder on first run and are
 * never edited in place; an agent learns the formats by reading the copies (docs/spec/customization.md).
 */
export const shippedDefaults: app.ShellDefaults = {
  settings,
  themes: {
    "default-dark": darkTheme,
    "default-light": lightTheme,
    "glass-dark": glassDarkTheme,
    "glass-light": glassLightTheme,
    "studio-dark": studioDarkTheme,
  },
  // Folder-form themes: their images, as base64 (written once, with the theme, by the host).
  themeAssets: { "studio-dark": { "portrait.png": studioDarkPortrait.trim() } },
  layouts: { study: studyLayout, focus: focusLayout },
};

/** Layout names offered by the command bar (the shipped ones; user-made layouts work via settings.json). */
export const SHIPPED_LAYOUTS: readonly { name: string; title: string }[] = [
  { name: "study", title: "Study" },
  { name: "focus", title: "Focus" },
];
