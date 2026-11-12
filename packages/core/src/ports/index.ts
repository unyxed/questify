/**
 * Ports: interfaces implemented by adapters (Rust host, Node CLI) and by test fakes.
 * Planned: EventStore, AIProvider, MediaProbe, Clock, Rng, Opener.
 */
export type { ConfigStore } from "./config-store";
export type { CourseRepo } from "./course-repo";
export type { LogFields, Logger } from "./logger";
export type {
  DefaultFile,
  UserSpace,
  UserSpaceChange,
  UserSpaceKind,
  UserSpaceListener,
} from "./user-space";
export type { Opener } from "./opener";
export type {
  EnsuredWorkspace,
  ExecutionTarget,
  Workspace,
  WorkspaceChange,
  WorkspaceKey,
} from "./workspace";
export type { CancelSignal, RunRequest, TestRunner } from "./test-runner";
