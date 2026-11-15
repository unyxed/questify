/**
 * App services that depend on ports only: LessonSession, Progress, Hints, Roadmaps, SkillTree,
 * VideoSession, CourseMaker, Review, and the shell configuration loader.
 */
export {
  ShellConfig,
  type ArtSlotName,
  type ResolvedArt,
  type ResolvedArtSlot,
  type ResolvedTheme,
  type Scheme,
  type SettingsPatch,
  type ShellConfigDeps,
  type ShellDefaults,
  type ShellIssue,
  type ShellState,
} from "./shell-config";
export { AppConfig, type AppConfigDeps, type AppConfigState, type ConfigIssue } from "./app-config";
export {
  CourseLibrary,
  type CourseLibraryDeps,
  type CourseListing,
  type LessonFiles,
  type LoadedCourse,
  type LoadedLesson,
} from "./course-library";
export {
  validateCourse,
  validateLoadedCourse,
  type Finding,
  type Severity,
  type ValidationReport,
} from "./validate-course";
export { runTests, validateRunRequest, RUN_MAX_TIMEOUT_SECONDS } from "./run-tests";
export {
  selfCheckCourse,
  selfCheckLesson,
  type LessonCheck,
  type SelfCheckDeps,
  type SelfCheckReport,
  type SelfCheckStep,
} from "./self-check";
export {
  LessonSession,
  type LessonSessionDeps,
  type QuestRef,
  type RunKind,
} from "./lesson-session";
export { EventLog, type EventLogDeps, type LoadedEvents } from "./event-log";
export {
  Progress,
  type AwardBreakdown,
  type HintRecordOutcome,
  type LessonProgressRef,
  type ProgressDeps,
  type RunOutcome,
} from "./progress";
export {
  HintService,
  type HintStatus,
  type HintStatusItem,
  type UnlockedHintResult,
} from "./hints";
export { buildHintRequest, HINT_SYSTEM_PROMPT, type HintPromptContext } from "./hints-prompt";
export {
  REVEAL_STRUGGLE,
  WEAKEST_LIMIT,
  computeStats,
  struggleOf,
  type CourseProgress,
  type Stats,
  type StatsTotals,
  type WeakLesson,
} from "./stats";
