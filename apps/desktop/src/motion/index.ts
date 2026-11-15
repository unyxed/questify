/** Motion: tokens, springs, timeline helper, shared scheduler (docs/spec/motion.md). Idle means no loop. */
export {
  browserFrames,
  createScheduler,
  smoothToward,
  type FrameSource,
  type Scheduler,
  type Tick,
} from "./scheduler";

export {
  createSpringEasing,
  estimateSpringDuration,
  evaluateSpring,
  MOTION_DURATIONS,
  MOTION_EASINGS,
  SPRING_CONFIGS,
  type DurationToken,
  type EasingFn,
  type EasingToken,
  type SpringConfig,
  type SpringToken,
} from "./tokens";

export { createTween, type Tween, type TweenOptions } from "./tween";

export {
  action,
  createTimeline,
  delay,
  parallel,
  sequence,
  tween,
  type Timeline,
  type TimelineOptions,
  type TimelineStep,
  type TweenStepOptions,
} from "./timeline";

export {
  AdaptiveDegradation,
  MAX_TIER,
  P95_THRESHOLD_MS,
  STORAGE_KEY,
  WINDOW_SIZE,
  type DegradationState,
  type DegradationStorage,
  type DegradationTier,
} from "./adaptive-degradation";

export {
  RewardSequence,
  type RewardSequenceOptions,
  type RewardSequenceState,
} from "./reward-sequence";
