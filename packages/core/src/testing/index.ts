/** Test doubles for ports. Used by tests and stories; never wired into the running app. */
export { createCancelSource, type CancelSource } from "./cancel-source";
export { createInMemoryConfigStore, type InMemoryConfigStore } from "./in-memory-config-store";
export { createInMemoryCourseRepo } from "./in-memory-course-repo";
export { createInMemoryWorkspace, type InMemoryWorkspace } from "./in-memory-workspace";
export { createRecordingOpener, type RecordingOpener } from "./recording-opener";
export { createScriptedTestRunner, type ScriptedTestRunner } from "./scripted-test-runner";
export { createInMemoryUserSpace, type InMemoryUserSpace } from "./in-memory-user-space";
export { createRecordingLogger, type LogEntry, type RecordingLogger } from "./recording-logger";
export { SAMPLE_COURSE, lessonToml, sampleCourseFiles, type Files } from "./sample-course";
export { createFixedClock, type FixedClock } from "./fixed-clock";
export { createInMemoryEventStore } from "./in-memory-event-store";
export {
  createFakeAIProvider,
  type FakeAIAnswer,
  type FakeAIProvider,
  type FakeAIProviderOptions,
} from "./fake-ai-provider";
export * as progressEvents from "./progress-events";
export {
  SAMPLE_ROADMAP_CYCLIC_TOML,
  SAMPLE_ROADMAP_DIAMOND_TOML,
  SAMPLE_ROADMAP_GPU,
  SAMPLE_ROADMAP_GPU_TOML,
} from "./sample-roadmap";
export { asciiBytes, jpegBytes, pngBytes, webpBytes } from "./image-fixtures";
