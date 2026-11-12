/**
 * Ports: interfaces implemented by adapters (Rust host, Node CLI) and by test fakes.
 * Planned: EventStore, CourseRepo, Workspace, TestRunner, AIProvider, MediaProbe, Clock, Rng, Opener.
 */
export type {
  DefaultFile,
  UserSpace,
  UserSpaceChange,
  UserSpaceKind,
  UserSpaceListener,
} from "./user-space";
