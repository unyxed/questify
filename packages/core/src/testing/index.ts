/** Test doubles for ports. Used by tests and stories; never wired into the running app. */
export { createInMemoryConfigStore, type InMemoryConfigStore } from "./in-memory-config-store";
export { createInMemoryCourseRepo } from "./in-memory-course-repo";
export { createInMemoryWorkspace, type InMemoryWorkspace } from "./in-memory-workspace";
export { createScriptedTestRunner, type ScriptedTestRunner } from "./scripted-test-runner";
export { createInMemoryUserSpace, type InMemoryUserSpace } from "./in-memory-user-space";
export { createRecordingLogger, type LogEntry, type RecordingLogger } from "./recording-logger";
export { SAMPLE_COURSE, lessonToml, sampleCourseFiles, type Files } from "./sample-course";
