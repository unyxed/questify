/**
 * Domain: models, progression, XP rubric, skills and tiers, roadmap graph/layout/critical path,
 * hint pricing, validators, errors. Imports nothing outside this package.
 */
export { contrastRatio, luminance, mixHex, normalizeHex } from "./color";
export {
  CourseLoadError,
  CourseNotFoundError,
  HintRequestError,
  InvalidColorError,
  InvalidEventError,
  ProgressUnavailableError,
  ProviderBadOutputError,
  ProviderRefusedError,
  ProviderTimeoutError,
  ProviderUnavailableError,
  LessonLoadError,
  RepoAccessError,
  RunCancelledError,
  RunRequestError,
  SettingsFileUnreadableError,
  ShippedDefaultsInvalidError,
  ThemeAssetRefusedError,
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
export { resolveTarget, type ExecutionTarget } from "./execution-target";
export {
  CONTRAST_RULES,
  clampThemeContrast,
  type ColorToken,
  type ContrastRule,
  type ContrastWarning,
  type SurfaceToken,
  type ThemeColors,
} from "./theme-contrast";
export {
  GLASS_TEXT_MIN_CONTRAST,
  defaultHeat,
  defaultStates,
  deriveSurfaces,
  raiseGlassTint,
  resolveThemeExtras,
  type BackdropInput,
  type GlassInput,
  type HeatRamp,
  type ResolvedGlass,
  type ThemeExtras,
  type ThemeExtrasInput,
  type ThemeStates,
} from "./theme-tokens";
export {
  MESSAGE_MAX_CHARS,
  classify,
  visibilityOf,
  type ParsedCase,
  type RawRun,
  type ReportStatus,
  type TestOutcome,
  type TestReport,
  type TestResult,
  type TestVisibility,
} from "./test-report";
export { presetEnv, resolveRunCommand, type RunSettings } from "./presets";
export { replay } from "./replay";
export {
  DEFAULT_ROLLOVER_HOUR,
  dayFromNumber,
  dayNumber,
  makeDayOf,
  type Day,
  type OffsetMinutes,
} from "./days";
export {
  AWARD_FLOOR,
  DAILY_HINT_PENALTY_CAP,
  computeAward,
  hintPenalty,
  levelAt,
  levelThreshold,
  type AwardInput,
  type HintPenaltyInput,
} from "./progression";
export {
  TIER_COSTS,
  TIER_NAMES,
  canRequestTier,
  isTierValid,
  nextUnlockableTier,
  previewHintCost,
  type CanRequestResult,
  type HintCostPreview,
  type HintTier,
  type HintTierName,
} from "./hints";
export {
  DEFAULT_FREEZE_RULES,
  summarizeStreak,
  type FreezeRules,
  type StreakSummary,
} from "./streak";
export type { ProgressEvent } from "./progress-events";
export {
  lessonKey,
  lessonStatus,
  projectProgress,
  type DeliveredHint,
  type LessonStatus,
  type ProgressSnapshot,
  type ProjectionContext,
} from "./progress-projection";
export { xpBand, type XpBand, type XpBandInput } from "./xp-rubric";
export {
  HEATMAP_DEFAULT_WEEKS,
  HEATMAP_MAX_WEEKS,
  buildHeatmap,
  intensityOf,
  type HeatmapDay,
  type HeatmapInput,
  type HeatmapModel,
  type Intensity,
} from "./heatmap";
export {
  THEME_ASSET_MAX_BYTES,
  THEME_ASSET_MAX_FILES,
  THEME_ASSET_MAX_SIDE,
  sniffImage,
  themeAssetExtensionKind,
  themeAssetNameProblem,
  themeAssetRefusal,
  themeFolderNameProblem,
  type ImageInfo,
  type ThemeAssetCheck,
  type ThemeAssetKind,
  type ThemeAssetRefusalReason,
} from "./theme-assets";
export {
  minArtScrim,
  resolveArtScrim,
  type ArtScrimInput,
  type ResolvedArtScrim,
} from "./art-scrim";
export {
  checkHintLeak,
  extractCodeBlocks,
  countCodeBlockLines,
  normalizeCodeTokens,
  jaccardSimilarity,
  longestSharedTokenRun,
  LEAK_SIMILARITY_THRESHOLD_DEFAULT,
  LEAK_SIMILARITY_THRESHOLD_TIER_3,
  LEAK_MAX_SHARED_TOKENS,
  LEAK_MAX_CODE_LINES_TIER_2,
  type CheckHintLeakParams,
  type LeakCheckResult,
  type LeakGuardOptions,
} from "./leak-guard";
export {
  findCycle,
  findGroupCycle,
  resolveNodeState,
  topologicalSort,
  validateRoadmap,
  type NodeKind,
  type NodeState,
  type RoadmapFinding,
  type RoadmapGraph,
  type RoadmapNode,
  type RoadmapProgressContext,
  type RoadmapRuleId,
  type RoadmapValidationResult,
} from "./roadmap";
export {
  computeLayers,
  orderLayers,
  layout,
  type LayoutOptions,
  type PlacedEdge,
  type PlacedLane,
  type PlacedNode,
  type Placement,
  type Point,
} from "./roadmap-layout";
export {
  DEFAULT_BLOB_SPRITE,
  DEFAULT_NYX_SPRITE,
  PET_STATES,
  frameToRgba,
  getAnimationFrame,
  parseHexColor,
  type ActiveFrameResult,
  type PetState,
  type Sprite,
  type SpriteAnimation,
  type SpriteFrame,
} from "./pet";
export {
  PET_SPEECH_POOLS,
  getPetSpeech,
  getSparkles,
  petReactionForEvent,
  type PetReaction,
  type PetReactionEvent,
  type Sparkle,
} from "./pet-reactions";
export {
  computeRewardPlan,
  getConfettiParticles,
  levelFractionAt,
  type ConfettiParticle,
  type RewardSegment,
  type RewardSequencePlan,
} from "./reward";
export {
  computeRadarChart,
  deriveRpgStats,
  deriveRpgVitals,
  type RadarAxisInput,
  type RadarAxisModel,
  type RadarChartModel,
  type RadarOptions,
  type RadarPoint,
  type RadarWebRing,
  type RpgVitals,
} from "./radar-chart";
export {
  SKILL_TIERS,
  SKILL_TIER_INDEX,
  SKILL_TIER_THRESHOLDS,
  mergeSkillRegistries,
  projectSkillTree,
  skillTierAt,
  validateSkillGraph,
  type LessonSkillBinding,
  type MergedSkillRegistry,
  type ProjectSkillTreeOptions,
  type SkillDefinition,
  type SkillGraphValidation,
  type SkillLessonRef,
  type SkillNodeState,
  type SkillRegistryMergeFinding,
  type SkillTier,
  type SkillTierReachedEvent,
  type SkillTreeSnapshot,
} from "./skill-tree";
