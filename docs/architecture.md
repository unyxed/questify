# Architecture

Hexagonal ("ports and adapters") layout with a strict dependency rule, enforced by dependency-cruiser (ADR 0002, 0011). Desktop app: Tauri 2 (ADR 0010).

## Layers

```
 apps/desktop (TypeScript, React)         UI: panes, canvases, motion; renders view-models
        |  calls
 packages/core (TypeScript, pure)         domain + app services + ports (interfaces)
        ^  implemented by
 src-tauri (Rust host)                    adapters: SQLite, files, runner, AI, ffmpeg, opener
```

Rules: `desktop -> core`; `core` imports nothing from `desktop` or Tauri; adapters implement `core` ports. Composition happens in one place: `apps/desktop/src/bootstrap.ts` wires Tauri-backed adapters into services. Tests wire in-memory fakes instead.

Inside `core` the order is one-way: `domain` imports nothing from the other layers; `ports` and `formats` may import `domain`; `app` may import `domain`, `ports` and `formats`. `apps/desktop` and `packages/cli` import `@questify/core` only through its public entry point (never its internal files), and screens, views and canvases never import `adapters/`. All of this is enforced by `.dependency-cruiser.cjs` and proven by the fixtures in `contracts/` (`pnpm deps`, `pnpm test:contracts`); `packages/core` is also lint-checked for DOM, I/O, clock and randomness use.

## Repository layout

```
packages/core/src/
  domain/      models, progression, XP rubric, skills + tiers, roadmap graph/layout/critical path, hint pricing, validators, errors
  formats/     zod schemas + TOML/JUnit parsing for lesson, course, roadmap, skills, chapters, results, events
  ports/       interfaces: UserSpace, EventStore, CourseRepo, Workspace, TestRunner, AIProvider, MediaProbe, Clock, Rng, Opener
  app/         services: ShellConfig (themes, layouts, settings: validate, stage, swap, last good), LessonSession, Progress, Hints, Roadmaps, SkillTree, VideoSession, CourseMaker, Review
  testing/     in-memory fakes of ports for tests and stories (never wired into the running app)
apps/desktop/src/
  shell/       title bar, PaneGrid, rail, dock, command bar (cmdk), toasts, view registry, window-controls interface, routing (later)
  screens/     home, quest, video, results, map, tree, library, stats, settings, maker
  views/       components: XPRing, Heatmap, TestList, CodeEditor, ChapterTimeline, VideoPlayer, Toast, badges
  canvas/      PixiJS scenes: MapCanvas, TreeCanvas, PetCanvas, effects
  motion/      tokens, springs, timeline helper, scheduler
  theme/       base styles (no color literals), theme to CSS-variable binding, light/dark/system and reduced-motion
  userspace/   shipped default files (settings, themes, layouts) and their tests now; keys, skins, mod host, sandbox RPC, API v1 later. The reload pipeline itself is core `app/ShellConfig` over the `UserSpace` port.
  adapters/    TypeScript side of the host ports: thin wrappers over Tauri `invoke` that implement `core` ports; the only code (with bootstrap.ts) allowed to import `@tauri-apps/*`
  bootstrap.ts wiring
src-tauri/src/
  commands/    thin typed commands: userspace (config folder, theme image read), store, fs, runner (host and Linux target), ai, media, opener (incl. `zed --wsl`), window (minimize, maximize, close, drag only; ADR 0014)
  userspace/   config-folder adapter: confined file names, first-run defaults, atomic writes, folder watcher, theme folders and the one confined read-only image command `userspace_read_asset` (ADR 0016)
  store/       SQLite event log
  runner/      spawn + scrub + timeout + caps
  media/       ffprobe/ffmpeg import pipeline
tools/         stdlib Python helper CLIs run by agents: video_prep.py (chaptering)
prompts/       agent-agnostic task prompts (ADR 0009)
docs/ examples/ tests mirror source in each package
```

## Where things live on disk

| What | Where (default, configurable) |
|---|---|
| Config | OS config dir `/questify/config.toml` (Windows: `%APPDATA%\questify\`) |
| Event log and projections | OS local data dir `/questify/events.sqlite3` (Windows: `%LOCALAPPDATA%\questify\`) |
| Logs | The OS log folder Tauri provides for the app identifier `dev.questify.app` (Windows: `%LOCALAPPDATA%\dev.questify.app\logs\`), daily files `questify.<date>.log`, the last 5 kept. The first line records version, OS and all folders. In debug builds the log is mirrored to the terminal. Level comes from `config.toml` `[logging] level`. |
| Course library | `~/questify/courses/<course-id>/` (one or more roots) |
| Learner workspace | `~/questify/workspace/<course-id>/<lesson-id>/` |
| Media cache (transcodes, posters) | OS local data dir `/questify/media/` |
| Roadmaps | `~/questify/roadmaps/<roadmap-id>.toml` |
| User space (themes, layouts, keys, skins, mods, history) | OS config dir `/questify-app/` |

Debug builds only (ADR 0017): if `QUESTIFY_E2E_HOME` is an absolute folder, every root above moves under it (`config/`, `data/`, `logs/`, `home/` for the library and workspace). Release builds ignore the variable. It exists so end-to-end runs never touch real data.

Never write to the course library when learning. The workspace is the learner's copy of `starter/`; the embedded editor and Zed both edit it; the host watches it.

**`config.toml` (format version 1, implemented in M0.5).** App configuration, written once on first run with comments and never overwritten, read once at startup (restart to apply edits). The schema is `packages/core/src/formats/config.ts`; unknown keys are errors, and a broken file falls back to defaults with a toast and a log line naming the key. Keys today: `format_version = 1`; `[logging] level = "debug" | "info" | "warn" | "error"` (default `info`); `[targets.linux] distro = "<WSL distro name>"` (optional; ADR 0013); `[library] roots = ["~/questify/courses", ...]` (folders that contain course folders; `~` is the home folder; empty means the default `~/questify/courses`, which is not created until needed). Per-course overrides arrive with the milestones that use them.

**Course library access (M1.2).** `core` reads courses through the `CourseRepo` port (four read-only calls: list course folders, list sub-folders, list files, read text) and parses with the format schemas in `CourseLibrary`, so the app (Rust adapter, `src-tauri/src/courses/`) and the CLI (Node adapter, `packages/cli/src/node-course-repo.ts`) behave the same. Adapters only move text: paths must be safe relative paths (`isSafeRepoPath`; no `..`, backslash, colon, `$`, control characters, Windows device names such as `CON` or `nul.txt`, or names ending in a dot or space), nothing may resolve outside the course folder (symlinks and Windows junctions included; the checked path is the one read), files are UTF-8 text up to 1 MB, listings are capped at 2000 files (which 2000 is not specified past that cap). The host does its file work on the blocking pool. Library roots must be absolute (or start with `~`) and can be set once per run (a reloaded window may repeat the same roots; changing them needs a restart), so the page cannot re-point the library after start-up. A refusal by an adapter becomes a per-file problem in `CourseLibrary`, never a failure of the whole library. Both adapters and the in-memory fake pass one contract suite (`packages/cli/src/course-repo.contract.ts`, mirrored in Rust). `CourseLibrary` collects problems per file (file, field, message) instead of stopping at the first, so one broken lesson never hides a course; `loadLesson` is the strict call and throws `LessonLoadError`. Look and layout are not here; they are in `questify-app/` (`spec/customization.md`).

**Workspace (M2.1).** `core` reaches the learner's copy of `starter/` through the `Workspace` port (`ensure({course, lesson, target})` returns `{created, files}`); the Rust adapter is `src-tauri/src/workspace/` with one thin command, `workspace_ensure`. The first open copies `lessons/<lesson>/starter/` into `<home>/questify/workspace/<course>/<lesson>/` (staging folder, then an atomic rename, so a crash never leaves a half-copied workspace). An existing workspace is returned untouched: edits are kept and a deleted file stays deleted (`reset` is a later, confirmed action). Only `starter/` is copied, through the same confined, UTF-8, 1 MB, 2000-file reads as the course library; a symlink inside `starter/` is never followed. Only the `host` target exists; `linux` is refused with a clear message until M2.5 (keyed by target, ADR 0013). The in-memory fake and the Rust adapter share one case list (`packages/core/src/testing/workspace.contract.test.ts`, `src-tauri/src/workspace/tests.rs`). The desktop adapter (`adapters/tauri-workspace.ts`) is wired into `bootstrap.ts` by M2.4, which is its first consumer.

**Test runner (M2.2).** `core` runs tests through the `TestRunner` port (`RunRequest` in, `RawRun` out) and `app/runTests` parses JUnit XML (`formats/junit.ts`, `fast-xml-parser` with its bundled validator) into a `TestReport` (`domain/test-report.ts`). Adapters only copy files, spawn and report: the Rust host (`src-tauri/src/runner/`, command `runner_run`; Windows job object, `CREATE_NO_WINDOW`) and the Node CLI (`packages/cli/src/node-test-runner.ts`) pass one contract suite. Details and decisions: `spec/test-runner.md`. The desktop adapter (`adapters/tauri-test-runner.ts`) is wired into `bootstrap.ts` by M2.4.

**Self-check (M2.3).** `core/app/self-check.ts` (`selfCheckLesson`, `selfCheckCourse`) checks a lesson through the `CourseRepo` and `TestRunner` ports only: starter fails, solution passes, every broken variant is rejected, results are stable (rules S001 to S005, `spec/lesson-format.md`). `questify validate --check` (CLI, Node adapters) runs it after the structural rules. The in-app course maker and the later quality gates reuse the same service.

**Lesson session (M2.4).** `core/app/LessonSession` is what the quest screen talks to: it prepares the workspace, reads and saves its files, watches it for edits made in Zed, opens it in Zed (`Opener` port, host `zed <folder>`, no shell) and runs or submits the tests (visible tests for `run`, plus hidden for `submit`). It records nothing itself: the quest flow hands the finished report to `Progress` (M3.4). The `Workspace` port gained `read`, `write` (atomic) and `watch` (host `notify` watcher, event `workspace://changed`; our own `.tmp` files are never reported), all confined to the workspace folder. `TestRunner.run` takes a cancel signal (`CancelSignal`, structurally an `AbortSignal`): the host keeps a registry of runs by id (`runner_run`, `runner_cancel`), kills the whole tree and the run rejects with `RunCancelledError`.

**Quest screen (M2.4).** `screens/quest/` composes `LessonSession` with three small UI-side classes: `QuestFiles` (editor buffers: autosave, save before run, the rule that an outside edit is adopted when the buffer is clean and otherwise waits as a conflict), `QuestRun` (idle, running, done, cancelled, failed; one run at a time) and the `useQuest` hook (opens the workspace, loads files, watches it, tears everything down). Views: `CodeEditor` (CodeMirror 6; the caret glides only through the shared `motion/scheduler`, which runs a frame loop only while something animates) and `TestList`. The services are wired in `bootstrap.ts`.

**Event log (M3.1).** `core` records and reads progress through the `EventStore` port (`append(NewEvent) -> StoredEvent`, `read(afterId)`) and the typed `app/EventLog` service in front of it: it validates each payload against `formats/events.ts`, stamps the time from the injected `Clock`, and on load keeps only events this version understands (unknown types, newer schema versions and payloads that do not fit are skipped and counted in one warning, never deleted). The Rust adapter (`src-tauri/src/store/`, commands `store_append`, `store_read`) is SQLite with `rusqlite` (bundled, so nothing to install): WAL, `PRAGMA user_version` migrations, a file from a newer app is refused with a clear message, and triggers abort any UPDATE or DELETE so append-only is enforced by the database. The host assigns ids and never looks inside the JSON payload. If the file cannot be opened the app still starts and every store command answers with the reason. The in-memory fake and the Rust adapter share one case list (`packages/core/src/testing/event-store.contract.test.ts`, `src-tauri/src/store/tests.rs`). Event shapes: `spec/event-log.md`. The desktop adapter (`adapters/tauri-event-store.ts`) is wired into `bootstrap.ts` by M3.4.

**Projections (M3.2).** Progress views are pure functions in `core/domain` over the validated event log: `projectProgress(events, {dayOf, now})` returns XP, level, streak and per-lesson status in one pass. `domain/progress-events.ts` restates only the event fields the rules read (domain imports nothing from `formats`), and the validated `KnownEvent` is assignable to it. The time zone is injected as a UTC-offset function (`makeDayOf`), supplied by the desktop edge in M3.4. Rules and decisions: `spec/progression.md`, "Implementation notes".

**Progress service and Home (M3.4).** `core/app/Progress` is the one place that writes progress. `recordRun(ref, kind, report)` appends `TestRunFinished` and, for the first passing `submit` of a lesson, computes the award with `computeAward` from the lesson's attempt history and appends `LessonCompleted` (the exact XP is recorded, so later rule changes never rewrite history). It returns a `RunOutcome` (award breakdown, level-up) for the results display. Writes are serialised so two quick submits cannot complete a lesson twice, a refused append rejects the call (the results still show, with a clear "progress could not be saved" message; a pass records two events, so if the second is refused the attempt is kept and passing again completes the lesson normally), `load()` reads the log at start, and if that read failed `recordRun` and `lessonOpened` retry it first and refuse with `ProgressUnavailableError` rather than record on an unread history (which could award a lesson twice). Course ids are the course folder names (rule C001) and lesson ids come from `lesson.toml`. The desktop supplies the system `Clock` and the local `dayOf` (UTC offset per instant plus the rollover hour, default 04:00) in `bootstrap.ts`; the Home screen, the dock and the Quest results read the snapshot through `useProgress`.

## Key data flows

**Run / submit.** UI intent -> `LessonSession` -> ensures workspace -> builds run request (workspace files + visible tests, plus hidden on submit) -> `TestRunner` port (host copies to a temp dir, runs the lesson command with timeout and caps, returns JUnit XML) -> `core` parses into `TestReport` -> events appended (`TestRunFinished`, `LessonCompleted`) -> projections update (XP, level, streak, heatmap, skills) -> UI re-renders and plays reward effects.

**Hint.** `Hints.request(tier)` -> price from `domain/hints` -> authored hint if present, else `AIProvider` (lesson + learner code + last test output, never the solution) -> leak check -> `HintRequested`/`HintDelivered` -> penalty applied by projection.

**Watch a chapter.** `VideoSession.start(chapter)` -> player loads the (possibly transcoded) media -> bounded playback -> `ChapterWatched` -> practice unlocks.

**Skill tree.** Projection over `LessonCompleted` plus lesson skill shares -> skill XP and tiers -> `SkillTierReached` view events -> `TreeCanvas` and effects.

**Create course.** `CourseMaker` stages per `spec/course-maker.md`, using `AIProvider`, `TestRunner`, and `tools/`; writes through `CourseRepo`; emits `CourseCreated`.

## State and rendering

Single source of truth: the event log. Projections are pure functions of events, rebuilt on demand and cached. Screens receive view-models; canvases receive scene data and a camera, never raw events or DB rows.

## User space and mods

`~/.config` equivalent `questify-app/` holds themes, layouts, keys, skins, and mods (`spec/customization.md`). The shell reads them through a `UserSpace` port (host watches files). Mods run in a sandbox and see only the mod API: read-only view-models plus validated intents. Nothing in user space can write events, change XP rules, or reach the host's file, process, or network commands.

## Platform support

Windows 11, macOS, Linux via Tauri. The app always runs on the host OS (on Windows, the Windows host). Lessons run on an **execution target**: `host`, or `linux` (a WSL2 distro on Windows, the host on Linux; ADR 0013). The event log, config and progress are host-only and identical for every target. CI matrix: windows-latest, ubuntu-latest, macos-latest; the WSL target is checked by hand. Paths go through the host (no string path joins in `core`).

## Extension points

A registry in `bootstrap.ts` maps names to implementations for: `AIProvider` adapters, language runner presets, lesson kinds (`code`, `chapter`, `quiz`, `project`, later `review`, `teach_back`), achievement rules, pet skins and themes, motion effects.

## Cross-cutting

- Time and randomness are injected (`Clock`, `Rng`).
- The UI never blocks: host commands are async and cancellable.
- Errors: typed error classes in `core/domain/errors.ts`; the UI maps them to toasts.
- Logging: file only (the `Logger` port; the app never uses `console`). The in-app debug panel and "open log folder" arrive with the Settings screen (roadmap M5.6).
- Formats are versioned; loaders migrate older versions and refuse newer ones with a clear message.
- Security posture: running lesson code is running arbitrary code. Best-effort isolation (temp dir, scrubbed env, timeout, output caps, no shell; the Linux target's login shell inside the distro, argument-safe form only, is the one exception, ADR 0013 point 6). Tauri capabilities are least-privilege: only the commands above, no remote content, strict CSP.
