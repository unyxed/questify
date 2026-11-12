/**
 * Domain: models, progression, XP rubric, skills and tiers, roadmap graph/layout/critical path,
 * hint pricing, validators, errors. Imports nothing outside this package.
 */
export { contrastRatio, luminance, mixHex, normalizeHex } from "./color";
export {
  CourseLoadError,
  CourseNotFoundError,
  InvalidColorError,
  LessonLoadError,
  RepoAccessError,
  SettingsFileUnreadableError,
  ShippedDefaultsInvalidError,
  describeProblem,
  type Problem,
} from "./errors";
export {
  REPO_MAX_LISTED_FILES,
  REPO_MAX_TEXT_BYTES,
  isSafeCourseFolder,
  isSafeRepoPath,
  utf8Length,
} from "./repo-path";
export {
  CONTRAST_RULES,
  clampThemeContrast,
  type ColorToken,
  type ContrastRule,
  type ContrastWarning,
  type ThemeColors,
} from "./theme-contrast";
