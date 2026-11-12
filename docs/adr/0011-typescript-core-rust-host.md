# 0011 - Pure TypeScript core, thin Rust host

Status: accepted
Date: 2026-11-12
Amends: 0002 (layers keep the same rules, new packages)

## Context
The logic that matters (XP, levels, skills, roadmap layout, validators, event projections) is pure and heavily tested. The Rust host is needed only for things a webview cannot do: files, SQLite, processes, ffmpeg.

## Decision
- `packages/core` (TypeScript, no DOM, no Tauri imports): domain models, projections, validators, layout, schemas (zod), app services that depend on **ports** (interfaces).
- `src-tauri` (Rust): adapters that implement the ports as Tauri commands: event store (SQLite), file system and watcher, test runner (spawn, env scrub, timeout, output caps), AI CLI/HTTP providers, ffmpeg/ffprobe, opener. Commands are thin and typed; no business rules in Rust.
- `apps/desktop` (TypeScript/React): UI, canvas views, motion. Talks only to `core` services.
- Boundaries enforced with dependency-cruiser (replaces import-linter).
- Existing Python tools (`tools/video_prep.py`) remain standalone, agent-run CLIs; they are not part of the app runtime.

## Consequences
- Core tests are fast (vitest, fast-check) and run anywhere.
- One language for rules and UI; Rust stays small and reviewable.
- Event log schema and file formats are unchanged (ADR 0003, 0004, 0006).

## Alternatives considered
- Python core with a sidecar process: packaging and cross-platform pain.
- Logic in Rust: harder to iterate with the UI and agents.
