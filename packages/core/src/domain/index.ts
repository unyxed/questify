/**
 * Domain: models, progression, XP rubric, skills and tiers, roadmap graph/layout/critical path,
 * hint pricing, validators, errors. Imports nothing outside this package.
 */
export { contrastRatio, luminance, mixHex, normalizeHex } from "./color";
export {
  InvalidColorError,
  SettingsFileUnreadableError,
  ShippedDefaultsInvalidError,
} from "./errors";
export {
  CONTRAST_RULES,
  clampThemeContrast,
  type ColorToken,
  type ContrastRule,
  type ContrastWarning,
  type ThemeColors,
} from "./theme-contrast";
