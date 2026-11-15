/**
 * Ports: interfaces implemented by adapters (Rust host, Node CLI) and by test fakes.
 * Planned: AIProvider, MediaProbe, Rng.
 */
export type { ConfigStore } from "./config-store";
export type { CourseRepo } from "./course-repo";
export type { LogFields, Logger } from "./logger";
export type {
  DefaultAsset,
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
export type { Clock } from "./clock";
export type { EventStore, NewEvent, StoredEvent } from "./event-store";
export type {
  AIPurpose,
  AIProvider,
  AIRequest,
  AIResponse,
  AIResponseFormat,
  AIUsage,
  Message,
  ProviderCapabilities,
  ProviderStatus,
} from "./ai-provider";
