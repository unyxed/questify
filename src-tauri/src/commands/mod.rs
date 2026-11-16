//! Thin typed commands: app (paths, config, logging), courses, userspace, workspace, then store, fs, runner,
//! ai, media, opener as their milestones arrive. Registered in `lib.rs`.

pub mod ai;
pub mod app;
pub mod courses;
pub mod runner;
pub mod store;
pub mod targets;
pub mod userspace;
pub mod workspace;
