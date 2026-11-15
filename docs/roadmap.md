# Roadmap

Build order: prove the risky platform pieces first, then the practice loop (the product), then the game layers. Each milestone is a thin vertical slice you can run. Work on one milestone at a time; tick steps when their "Done when" is true. Order changes only by editing this file.

Legend: `[ ]` todo, `[x]` done.

## M0 - Scaffold and platform spike

- [x] **M0.1 Repo skeleton.** pnpm workspace: `packages/core`, `packages/cli`, `apps/desktop` (Tauri 2 + Vite + React + TypeScript), `src-tauri`. Empty modules with docstrings per `architecture.md`. *Done when:* `pnpm install` and `pnpm tauri dev` open a blank window.
- [x] **M0.2 Platform spike (decides risks).** In a throwaway route: (a) play an H.264/AAC MP4 and a transcoded file in the webview with a chapter-bounded player; (b) PixiJS scene with 500 nodes and edges at 60 fps with camera glide; (c) CodeMirror editing a file with host file-watch and `zed <path>` launch; (d) spawn a test command from Rust with timeout; (e) run a command, read/write and watch files in a WSL distro and open it in Zed; (f) a frameless window with custom controls and light/dark/system theme. *Done when:* results are recorded in `docs/spec/video-playback.md` ("Verified platforms") on Windows, and on macOS/Linux where available, and any red result has a written fallback.
- [x] **M0.3 Quality gates.** ESLint, `tsc --strict`, vitest, fast-check, dependency-cruiser contracts encoding the layer rules, `cargo clippy` and `cargo test`. Everything project-local: pinned toolchain (`.node-version`, `engines`, `packageManager`, `rust-toolchain.toml`) and a dependency-free `pnpm check:env` script that checks the prerequisites and says how to fix them, so a friend can build the project without global tools beyond Node, pnpm and Rust. *Done when:* `/verify` passes on the skeleton and a deliberate bad import fails the contract.
- [x] **M0.4 Declarative shell.** `PaneGrid`, rail, dock, command bar, and theme tokens are built from layout and theme JSON (shipped defaults in user space, see `spec/customization.md`), with schema validation and a reduce-motion flag, wired in `bootstrap.ts`. Includes the frameless window with the token-styled title bar and controls (ADR 0014) and the dark, light and system themes (`theme` setting, default `system`, live OS switch). *Done when:* editing the layout or theme file changes the running shell, a broken edit keeps the last good one, the window has no native title bar yet drags, resizes, snaps and maximizes, and switching theme (or the OS theme in `system` mode) restyles everything including the title bar. A token contrast test checks both palettes at AA.
- [x] **M0.5 Paths, config, logging.** Host commands for OS dirs, `config.toml`, file log. *Done when:* first run creates the dirs and a log line appears.

## M1 - Lessons and courses as files ([lesson-format](spec/lesson-format.md), [course-format](spec/course-format.md))

- [x] **M1.1 Schemas.** zod models for Lesson, Course, Source, Step, Hint, Skill, Chapter with `format_version`, including the optional execution `target` (`host` | `linux`) on course and lesson (ADR 0013). *Done when:* the example course loads in a test.
- [x] **M1.2 Loader.** `CourseRepo` port, host file adapter, and a Node adapter for the CLI. *Done when:* a malformed lesson raises a typed error with file path and field.
- [x] **M1.3 Validator + CLI.** Structural rules L001-L014, C001-C008 and K001; `pnpm questify validate PATH`. Deferred by design: the XP band of L004 (done in M3.3), matching test names and README behaviors for L013 (M10.3), the skill graph (M9.1); see `spec/lesson-format.md` "Validator status". *Done when:* the example course prints OK and each rule has a failing-fixture test.
- [x] **M1.4 Library screen.** Courses and lessons list with status. *Done when:* the example course appears and Enter opens a placeholder quest.

## M2 - Run real tests ([test-runner](spec/test-runner.md))

- [x] **M2.1 Workspace.** Create the learner workspace from `starter/` on first open; never overwrite edits. *Done when:* tested on all three OS runners. _Status: tests are OS-neutral and pass on Windows locally; the repo has no CI workflow yet, so the Ubuntu and macOS runs are pending until the CI matrix exists._
- [x] **M2.2 Runner (host) + JUnit parsing (core).** Temp-dir copy, scrubbed env, timeout, output caps. On Windows every spawned child is created with `CREATE_NO_WINDOW` so no console window appears. A Node runner adapter for the CLI shares one contract test suite with the Rust one. *Done when:* starter reports failures and solution all passed on both adapters. _Status: proven with a `node` fixture lesson (pytest is not installed here; the pytest example course is exercised in M2.3). Windows only so far; Ubuntu and macOS (and the Unix process-group code, which cannot compile on Windows) await the CI matrix._
- [x] **M2.3 Self-check command.** `questify validate --check` runs starter/solution/broken/determinism. *Done when:* a broken solution that passes is rejected clearly. _Status: proven by CLI tests on `node` fixture courses (exit 1, rule S003, the variant named) and by the real `hello-lists` course with pytest (run once in a throwaway venv; that test auto-skips where pytest is missing, so CI proof of the real course is pending until CI installs pytest)._
- [x] **M2.4 Quest screen.** Instructions, embedded editor with file tabs, test list, run/submit, "open in Zed" with two-way sync. The built-in editor is the default for small practices and has a Vim mode setting and an animated caret; "Open in Zed" is for larger projects. The caret animation runs only through the shared scheduler and turns off under reduce-motion. *Done when:* you edit in the app (with Vim mode on or off) or in Zed, press run, and see results update, and the caret animation stops under reduce-motion. _Status: proven by jsdom tests of the whole screen on in-memory fakes (edit, Ctrl+Enter, results, cancel, Zed edits and conflicts, Vim and caret on/off, reduce-motion) plus Rust tests of the workspace files, watcher, Zed launcher and cancel. Not yet seen by eye in the running app, and Zed only through the launcher test; reset, hints and previous/next lesson are deferred to the milestones that own them._
- [ ] **M2.5 Linux target (WSL).** Execution targets per ADR 0013: target resolution (lesson, course, host), workspace keyed by target, `linux` runner adapter (distro keep-alive, login-shell argument-safe exec, Linux-side timeout, polling watcher, path translation), Zed `--wsl`, the Settings > Health WSL checks (and GPU when a lesson requires it), and Settings > Targets (detect installed distros, default plus per-course override). The Linux-adapter checks need WSL, so they run by hand on a developer machine (not in CI). *Done when:* with a stopped distro, `Continue` on Home resumes a Linux lesson in one click in the same window with inline status and no console window, on any installed distro; the shared runner contract suite passes for both adapters, a small Linux-only fixture lesson (for example one that needs a Linux tool or path) runs on the `linux` target, and the same pass produces identical progress events and XP as on `host`.

## M3 - Progress, XP, levels ([progression](spec/progression.md))

- [x] **M3.1 Event log.** SQLite in the host, append-only, schema versioning. *Done when:* events survive restart and a test replays them, within the budgets in `spec/performance.md`. _Status: proven by Rust tests (restart, append-only triggers, newer-file refusal, migrations), the shared EventStore contract suite, EventLog tests and replay properties; budgets measured in `pnpm perf`. The store is not wired into the UI until M3.4._
- [x] **M3.2 Projections.** Pure functions for XP, level, streak, lesson status. *Done when:* property tests pass (XP monotonic without penalties, streak never negative) and the fold-100k-events budget in `spec/performance.md` holds. _Status: day, level, award, penalty, streak and snapshot functions in `core/domain` with property, golden and edge tests (rollover, DST, future-dated events); 100k events project in 34 ms. Rest days (M4.3), the heatmap (M4.1) and review activity (M12) are not part of this step._
- [x] **M3.3 XP rubric validator.** Difficulty x minutes bands, rationale required. *Done when:* out-of-band XP fails L004. _Status: `domain/xp-rubric.ts` plus the L004 check in the validator; edge, rounding, quiz and project cases tested; the example course still validates. The rationale-names-the-factors check stays with the M10.3 lints._
- [x] **M3.4 Submit awards XP + Home.** Passing submit appends `LessonCompleted`; XP ring, level, streak, next quest on Home. *Done when:* restarting shows the same numbers. _Status: proven by core tests (`Progress`: award, no double completion, restart gives identical numbers, refused append), jsdom tests of the Quest results and of Home (including the restart case), and a clean start of the real app with the event log wired (log shows no progress error). The restart claim is proven by tests that rebuild `Progress` over the same store (and by the Rust restart test of the log), not by restarting the app by hand. Not seen by eye in the running window. Home shows only the ring, level, streak and Continue card; heatmap, rest days, daily summary and pet belong to M4, M7 and M12. Hints and solution reveal are recorded when M5 exists; the award rule already handles them._

## M3.5 - Theme format v2 and liquid glass ([ADR 0015](adr/0015-theme-format-v2-and-liquid-glass.md))

- [x] **M3.5a Format 2 and migration.** zod schema for version 2 (optional `surface2`/`surface3`, `heat`, `states`, `font.display`, `radius.lg`, `glass`, `backdrop`), `format_version` 1 or 2 accepted, version 1 migrated in memory, derived defaults in a pure `domain` function, `glass` setting in `settings.json`. *Done when:* a version 1 file loads, the shipped themes give the same CSS variables as before (plus the new derived ones), and a newer version is refused with a clear message. _Status: proven by format tests (v1 migrated in memory, v2 groups, out-of-range and unknown keys refused, `ext` still refused), golden tests that both shipped default themes yield exactly the original CSS variables and no issues, and a settings test for `glass`._
- [x] **M3.5b Contrast on glass.** The effective-surface check (tint over every backdrop color) with the tint raise and its warning. *Done when:* a failing glass theme is shown adjusted, named in the warning, and the file is untouched; property tests keep AA for any tint and backdrop. _Status: proven by unit, property and shell-level tests; resolving a worst-case glass theme takes 0.1 ms._
- [x] **M3.5c Binding and components.** CSS variables for every token, `data-glass` on the root (setting, theme, OS reduced-transparency), glass rules on the raised surfaces with a solid fallback, new tokens used by Home (display font, surface steps) and the dock. *Done when:* flipping the `glass` setting or the OS preference switches glass on and off live, and no new hardcoded color or radius exists (a test greps the CSS). _Status: proven by jsdom tests of the document binding (setting and OS preference flip glass live; leaving a glass theme removes every glass variable) and the CSS literal check; Home uses the display font and large radius, and flat themes keep their solid surfaces. Not seen by eye in the running app._
- [ ] **M3.5d Shipped glass theme and agent acceptance.** One extra shipped theme (liquid glass, light and dark variants), and an agent given only the generated user-space guide writes a valid version 2 theme (the guide itself is M13.1, so that half is checked in M13.5). *Done when:* both pass validation; the glass theme has been checked by eye in the running app (not verifiable by tests) and holds the frame budget on a real machine. _Status: the two shipped themes (`glass-dark`, `glass-light`, command bar: "Theme: liquid glass") load without a single contrast warning and are covered by tests; the by-eye check and the frame budget are still open._

## M3.6 - Image slots and theme folders ([ADR 0016](adr/0016-theme-folders-and-image-art-slots.md))

- [x] **M3.6 Art slots.** Raster images (PNG, JPG, WebP) from the theme folder only (`themes/<name>/theme.json` plus `assets/`), through a confined host asset command with size and count caps and hostile-input tests (traversal, symlinks, oversized, wrong type), the CSP gaining `blob:`, a shared `ArtSlot` view with required alt text, and a mandatory scrim so text stays AA. *Done when:* a themed portrait shows on Home, every hostile fixture is refused, and a theme folder can be copied to another machine and works. May move after M4 if M4 needs to come first. _Status: proven by format, scrim (property), shared hostile-case contract (TS fake and Rust), installer and Home tests; the theme folder copy is a Rust test. The host is the authority for the image rules. Not seen by eye in the running app; no story or flow test yet (no tooling, see `ideas.md`)._

## M4 - Heatmap and stats

- [x] **M4.1 Heatmap.** Day grid from events, 5 intensity levels. *Done when:* the grid is tested at two window sizes (structure; pixel-level visual tests need screenshot tooling, see `ideas.md`). _Status: the pure model (`domain/heatmap.ts`, fed by the per-day completion counts of the progress projection) has golden and property tests; the view is tested at two container widths (20 and 52 weeks) by structure, not by pixels, because there is no screenshot tooling yet (see `ideas.md`, visual and flow tests). It sits on Home. The per-frame drawing budget in `spec/performance.md` is an open manual check in the running app; the model has its own test. Not seen by eye in the running app._
- [x] **M4.2 Stats screen.** Totals, best streak, per-course progress, weakest lessons. *Done when:* numbers match a hand-computed fixture. _Status: `app/stats.ts` is tested against a four-lesson, two-course history worked out by hand (the arithmetic is in the test), and the screen shows exactly those numbers in jsdom tests; computing the page for 2800 lessons takes 0.8 ms. XP per week and the provenance mix from the Stats spec are not in this step. Not seen by eye in the running app._
- [x] **M4.3 Rest days.** Streak freezes per spec. *Done when:* a missed day within the allowance keeps the streak, tested. _Status: `summarizeStreak` bridges single missed days (2 per rolling 30 days; two missed days in a row always break it) and reports the rest days and the freezes left; tests cover the allowance, the rolling window, the pending case while today is open, and properties (freezes never shorten a streak, no window holds more than 2 rest days). Home shows the rest days left, the heatmap marks them with a dashed marker, Stats shows them. Not seen by eye in the running app._

## M5 - Hints and AI providers ([hints](spec/hints.md), [ai-providers](spec/ai-providers.md))

- [x] **M5.1 Authored hints.** Inspector panel with cost preview, penalties as events, daily cap, level floor. *Done when:* all tiers cost the specified XP and never drop a level. _Status: pure domain models, tier costs (5, 15, 40 XP), sequential unlocks, project lesson rejection, level-floor preservation, and the 100 XP daily cap proven by fast-check properties and golden tests. HintService connects progress event recording (HintRequested, HintDelivered, SolutionRevealed) with authored hint text. Quest screen features an InspectorPane with live cost preview, keyboard shortcut 'h', modal confirmation, free re-reading, and reference solution reveal._
- [x] **M5.2 Provider port + fake.** *Done when:* service tests run hints through the fake. _Status: standardized AIProvider port with complete/stream/check and typed request/response/errors. In-memory FakeAIProvider supports canned replies, stream chunks, call recording, and error simulation. Safe hints prompt builder excludes reference solution and hidden tests. HintService delivers AI hints through FakeAIProvider and caches them in progress events for free re-reading._
- [x] **M5.3 First real adapter.** `claude_code_cli` via the host. *Done when:* a tier-2 hint is produced for the example lesson. _Status: host AI runner in Rust (`src-tauri/src/ai/`) executes CLI subprocesses (`claude_code_cli`, `antigravity_cli`) in a confined scratch temp directory with Windows Job Object tree kill on timeout or cancel. Config schema updated for `[ai]` table. Tauri desktop adapter `createTauriAIProvider` connects `HintService` via Tauri commands (`ai_complete`, `ai_check`). Proven by Rust unit tests, shared contract tests, and example lesson integration test delivering a tier-2 hint._
- [x] **M5.4 Leak guard.** *Done when:* a fixture hint containing the solution is refused. _Status: pure domain leak-guard rules (`packages/core/src/domain/leak-guard.ts`) check 3-line code limit for Tier 2, prohibit code blocks for Tier 1, normalize tokens and identifiers to placeholders, compute 5-gram Jaccard similarity (thresholds 0.35 and 0.50), and detect shared runs (>12 tokens). HintService retries once with stricter leak warnings on failure, and on second rejection falls back to safe guidance without charging XP penalty (costXp = 0), recording leak_rejected. Proven by domain property/fixture tests and service integration tests._
- [x] **M5.5 More adapters.** `codex_cli`, `opencode_cli`, `openai_compat_http`, `anthropic_http`, `antigravity_cli`. *Done when:* each passes the shared contract test. _Status: host AI runner supports CLI subprocesses (codex, opencode, antigravity, claude) and HTTP chat completion endpoints (OpenAI-compatible endpoints like Ollama/LM Studio and Anthropic API) with secret isolation reading keys strictly from environment variables. Config schema and desktop adapter forward HTTP options and timeouts. All adapters pass the shared contract test in both Rust unit tests and TypeScript desktop tests._
- [x] **M5.6 Settings screen.** Choose provider, test connection. Also a diagnostics section: in-app debug log panel, open the config and log folders (deferred from M0.5). *Done when:* switching takes effect without restart, and the debug panel shows the latest log lines. _Status: SettingsScreen allows switching active AI provider among none, CLIs (claude, antigravity, codex, opencode), and HTTP endpoints with configurable base URL, model, and env keys. Changes update config.toml immediately via atomic write and take effect in HintService without app restart. Test Connection button calls host ai_check with live feedback. Diagnostics section features quick actions to open config and log folders, and an in-app debug log viewer showing recent lines from the rotating file log. Proven by Rust tests, Vitest screen/adapter tests, and zero-color-literal token compliance._

## M6 - Map v1 ([roadmap-format](spec/roadmap-format.md))

- [ ] **M6.1 Model + validator.** Cycle detection, R-rules. *Done when:* a cyclic fixture is rejected.
- [ ] **M6.2 Layered layout.** Deterministic layers and ordering. *Done when:* golden tests pass on three fixtures.
- [ ] **M6.3 Map canvas.** PixiJS nodes and edges, state colors, camera pan/zoom, selection, list view toggle. *Done when:* keyboard and mouse navigation work and a visual test matches.
- [ ] **M6.4 Progress binding.** *Done when:* completing a lesson changes its node from available to done with a pulse.

## M7 - Motion, pet, rewards ([motion](spec/motion.md), [pet-and-animation](spec/pet-and-animation.md))

- [ ] **M7.1 Motion tokens + scheduler + timeline helper.** Deterministic fake clock. *Done when:* tween/timeline property tests pass and an idle app runs no loop.
- [ ] **M7.2 Pet canvas.** Sprite format, atlas, states. *Done when:* every state renders crisply at integer scales.
- [ ] **M7.3 Reactions + speech.** *Done when:* a passing submit makes the pet celebrate.
- [ ] **M7.4 Reward sequences.** XP count-up, ring fill, level-up, test cascade, all skippable and reduce-motion safe. *Done when:* each plays and adaptive degradation kicks in under a throttled benchmark.

## M8 - Video quests ([video-playback](spec/video-playback.md), [video-chaptering](spec/video-chaptering.md))

- [ ] **M8.1 Import pipeline.** ffprobe, codec check, transcode, posters, thumbnails, with progress. ffmpeg and ffprobe ship with the app as Tauri sidecars so nothing needs installing (an ADR on the build and its license comes first); a system ffmpeg is an optional override. *Done when:* fixture clips (ready, needs transcode, audio-only, corrupt) behave as specified, and the import works on a machine with no ffmpeg installed.
- [ ] **M8.2 Player + chapter timeline.** Bounded playback, captions, keyboard. *Done when:* a chapter pauses at its end and replays.
- [ ] **M8.3 Quest flow.** `ChapterWatched`, practice unlock, no XP for watching alone. *Done when:* finishing practice unlocks the next chapter.
- [ ] **M8.4 Chaptering in the maker.** Probe, transcript, candidates, agent prompt, snap, validate as stages. *Done when:* a 10-minute sample becomes valid chapters and lessons with the fake provider.
- [ ] **M8.5 Health check.** ffmpeg, decode test, optional mpv fallback, OS-specific fixes. *Done when:* each failure prints a fix.

## M9 - Skill tree ([skill-tree](spec/skill-tree.md))

- [ ] **M9.1 Skill model + projection.** `skills.toml`, shares, tiers, unlock, merged registry. *Done when:* a golden event log yields expected skill XP and tiers.
- [ ] **M9.2 Tree canvas.** Pan, zoom, details, next-best-quest, list view. *Done when:* navigation tests and visual tests pass.
- [ ] **M9.3 Auto-update + effects.** Tier-up burst and edge light-up after a lesson. *Done when:* finishing a lesson updates the tree and plays the effect.

## M10 - Course maker and quality gates ([course-maker](spec/course-maker.md), [test-quality](spec/test-quality.md))

- [ ] **M10.1 Intake, outline, approval.** *Done when:* nothing is drafted before approval.
- [ ] **M10.2 Drafting by practice mode.** Generated vs provided prompts. *Done when:* both modes produce lessons on fixtures with correct provenance.
- [ ] **M10.3 Lints and traceability.** *Done when:* each has failing-fixture tests.
- [ ] **M10.4 Mutation gate.** Preset-based, Python first. *Done when:* a weak suite is rejected with surviving mutants listed.
- [ ] **M10.5 Blind-solve and red-team gates.** Fresh-context runs through the provider. *Done when:* a hardcodable fixture is sent back with a proposed hidden test.
- [ ] **M10.6 quality.json, badges, pilot review.** *Done when:* the library shows verified / pilot-approved / needs-human.
- [ ] **M10.7 Maker wizard.** *Done when:* a small course is created end to end from the app.

## M11 - Map v2

- [ ] **M11.1 Lanes, groups, critical path, estimates.** *Done when:* golden layouts and critical-path property tests pass.
- [ ] **M11.2 Minimap, search, zoom levels, skill overlay.** *Done when:* each works by keyboard and mouse.
- [ ] **M11.3 Editing with undo/redo; AI drafts as diff.** *Done when:* an invalid draft is never saved.
- [ ] **M11.4 Edge trails and completion choreography.** *Done when:* the critical path animates and completing a node reveals its dependents.

## M12 - Learning depth

- [ ] **M12.1 Review battles.** Spaced repetition of completed lessons. *Done when:* a lesson reappears on schedule and affects XP per spec.
- [ ] **M12.2 Teach-back.** *Done when:* a graded teach-back is recorded as an event.
- [ ] **M12.3 Boss projects.** *Done when:* hints are disabled in project lessons.
- [ ] **M12.4 Reading steps.** *Done when:* a source step opens and practice stays locked until acknowledged.
- [ ] **M12.5 Daily summary.** *Done when:* one key copies today's summary.

## M13 - Customization and mods ([customization](spec/customization.md))

- [ ] **M13.1 User space + generated AGENTS.md.** Config dir, schemas with `$schema`, `questify-app check`, `ls`, `skill`. *Done when:* an agent given only the generated `AGENTS.md` adds a valid theme and layout.
- [ ] **M13.2 Hot reload, last-good, history.** Watcher, validate-stage-swap, snapshots, undo command (the watcher and last-good swap exist since M0.4). Also: pane sizes persist per layout across restarts (deferred from M0.4). *Done when:* a broken edit never changes the running app and undo restores the previous snapshot.
- [ ] **M13.3 Keys, custom commands, skins.** *Done when:* a custom key sequence and a swapped pet skin work without code.
- [ ] **M13.4 Mod runtime and API v1.** Sandboxed iframe/worker, RPC, permissions, versioning, crash-loop disable. *Done when:* the hostile-mod test suite (network, parent window, IPC, event writes) all fail as required.
- [ ] **M13.5 Agent acceptance.** An agent builds a focus-timer dock item and a weekly XP panel from `AGENTS.md` alone. *Done when:* both pass `check`, load, and cannot exceed their permissions.
- [ ] **M13.6 Customize command.** Prompt for the user's provider, headless run scoped to the config dir. *Done when:* "make the dock show my streak bigger" changes the dock and is undoable.

## M14 - Cross-platform hardening and packaging

- [ ] **M14.1 CI matrix.** Windows, Ubuntu, macOS: lint, types, contracts, unit, Rust tests, host integration. *Done when:* green on main.
- [ ] **M14.2 Installers.** MSI/NSIS, dmg, AppImage/deb via Tauri, including the ffmpeg/ffprobe sidecars. *Done when:* a clean machine runs the app from an installer and imports a video with nothing else installed.
- [ ] **M14.3 WSL and Linux checklist.** Re-run the WSL target checks (M2.5) on a clean machine and a native Linux install. *Done when:* results are recorded in conventions.
- [ ] **M14.4 Backup/export.** *Done when:* an export/import round trip gives identical projections.
- [ ] **M14.5 Theme and keys pass.** Accent options, AA contrast check of both palettes (the shipped palettes already have a test since M0.4), every screen lists its keys, the macOS overlay title bar (ADR 0014; M0.4 uses `decorations: false` on all platforms), and dropping `style-src 'unsafe-inline'` from the CSP if nothing needs it. *Done when:* the accessibility checklist in `design-language.md` passes.
