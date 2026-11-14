# AGENTS.md

Shared instructions for every coding agent working in this repo (Claude Code, Codex, opencode, others).
`CLAUDE.md` imports this file; keep the real rules here so all tools see the same thing.

## What this is

**questify** (working name, easy to rename): a personal, offline, desktop learning game.
A sleek Tauri app (a "workstation", not a website) that runs interactive, game-like courses next to the user's editor (Zed):
lessons with real tests, XP and levels, a streak heatmap, a roadmap view, a skill tree, in-app video, a pixel pet, and a hint
system that costs XP. Courses are built from human-made sources with an agent writing the practice
and tests around them. Full picture: `docs/vision.md`.

Single user, single machine, no cloud, no web server. Must work on Windows 11, macOS, and Linux (CI matrix: Windows, Ubuntu, macOS); lessons can run on a `linux` execution target (a WSL distro on Windows) with identical progress (`docs/adr/0013-execution-targets-host-and-linux.md`, manual check). Windows 11 is the primary development platform.

## Read order before you change anything

1. `docs/vision.md` (why, principles, non-goals)
2. `docs/architecture.md` (layers, dependency rule, where things live)
3. The spec for the area you are touching in `docs/spec/`
4. `docs/roadmap.md` (current milestone; work on ONE milestone at a time)
5. `docs/adr/` (decisions already made; do not relitigate without a new ADR)

If code and a spec disagree, the spec wins until a human changes it. If a spec is silent or ambiguous, ask; do not invent.

## Stack and commands

Tauri 2 (Rust host) + TypeScript/React UI + PixiJS canvases + CodeMirror 6 editor; pure TypeScript core with zod schemas; SQLite via Rust; vitest, fast-check, Playwright. Why: `docs/adr/0010-gui-tauri-workstation.md`, `docs/adr/0011-typescript-core-rust-host.md`.

```
pnpm install                  # install
pnpm tauri dev                # run the app
pnpm questify validate PATH    # validate a course or lesson (add --check for the self-check)
pnpm test                     # vitest (core, views)
pnpm lint && pnpm typecheck   # eslint + tsc --strict
pnpm deps                     # dependency-cruiser layer contracts
cargo test && cargo clippy -- -D warnings   # in src-tauri
pnpm e2e                      # Playwright flows against the real debug app (Windows only, ADR 0017; slow, not part of /verify)
```

External tools (checked by Settings > Health): `ffmpeg`/`ffprobe` (video import). Optional: `mpv` (fallback player), `faster-whisper` (transcripts). Repo tools: `tools/video_prep.py` (stdlib Python, run by agents). Agent prompts: `prompts/`.

Run lint, types, contracts, and tests before saying anything is done (`/verify` does all of them).

## Architecture rules (hard)

- Layers: `apps/desktop -> packages/core`; the Rust host implements `core` ports. Composition happens only in `apps/desktop/src/bootstrap.ts`.
- `packages/core` is pure: no DOM, no Tauri, no I/O, no clock (inject `Clock`), no randomness (inject `Rng`).
- Services in `core/app` use ports (interfaces) only. The UI never touches SQLite, processes, or AI providers directly; it calls `core` services and renders view-models.
- The Rust host is thin: typed commands, no business rules.
- On-disk formats (lesson, course, roadmap, results, events) are contracts. Change them only with a `format_version` bump and a migration (see `docs/spec/`).
- Progress comes only from the append-only event log (`docs/adr/0004-event-log-progress.md`). Never store derived totals as the source of truth.
- The app must be fully usable with no AI provider configured. AI is an enhancement behind a port.

## Conventions

- TypeScript strict; no `any` without a comment. Parse disk data with zod. Prefer plain readonly types.
- Never join paths as strings in `core`; the host owns paths. No hardcoded `/` or `\`. Subprocess with argument lists, never a shell.
- No `console.log` in app code; use the logger (file + debug panel).
- Errors: typed error classes in `core/domain/errors.ts`; the UI turns them into friendly toasts. Never show raw stack traces to the user.
- Small modules, one responsibility. If a file passes ~300 lines, split it.
- Tests mirror the source. Core logic is test-first. UI gets stories and visual tests. See `docs/conventions.md`.
- Design follows `docs/spec/design-language.md`: tokens only, no literal colors, fixed-viewport workstation, canvas for the world.
- Commits: Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`). One logical change per commit.

## Workflow

- Work from `docs/roadmap.md`. Do the next unchecked step only. Tick it when its "Done when" is true.
- New idea mid-task? Append it to `docs/ideas.md` (use `/idea`) and continue. Do not build it.
- Hard-to-reverse decision (dependency, format, architecture)? Write an ADR first (`/new-adr`).
- Update docs in the same change as the code they describe.
- New dependency: justify it in the PR/commit message; prefer stdlib. No dependency may be imported by `domain/` except pydantic.

## Do not

- Do not give user-space code (mods, layouts, skins) any path to the event store, XP rules, runner, filesystem, network, or processes. The mod API is read-only view-models plus validated intents (`docs/spec/customization.md`).
- Do not hardcode look or layout in components that should come from tokens and layout files; the shell is data-driven.
- Do not scrape or automate against any paid learning site, and do not copy copyrighted course text into this repo. Courses store pointers to sources, not copies (`docs/adr/0005-source-pointers-provenance.md`).
- Do not build a website: no server, no browser dependency, no page-style layouts. The app is a native Tauri window.
- Do not download, rip, or mirror videos. Play files/URLs the user supplies.
- Do not ship video the webview cannot play; use the import pipeline in `docs/spec/video-playback.md`.
- Do not run animation loops outside the shared scheduler (`docs/spec/motion.md`); idle means no loop.
- Do not ship a generated lesson that has not passed the quality gates (`docs/spec/test-quality.md`); never weaken a check to make a lesson pass.
- Do not use OS-specific paths, shells, or signals without a platform branch and a test on that platform.
- Do not enable Tauri capabilities beyond the commands in `docs/architecture.md`; no remote content, strict CSP.
- Do not add telemetry or any network call that is not an explicit, user-configured AI provider call.
- Do not write secrets (API keys) to disk in the repo or config files; read them from environment variables.
- Do not change a spec, format, or ADR silently while implementing something else.

## Definition of done

Lint, format, types, import contracts, and tests pass; the relevant spec/doc is updated; the roadmap step is ticked; the change is runnable (`pnpm tauri dev`) or covered by a test that proves it works.
