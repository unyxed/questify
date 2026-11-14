# Conventions

## Tooling

- Node 22+ with pnpm workspaces; Rust stable for `src-tauri`. Lockfiles committed.
- TypeScript strict everywhere. Lint/format: ESLint + Prettier (or Biome if chosen in an ADR). Rust: `cargo fmt`, `cargo clippy -D warnings`.
- Tests: vitest (+ fast-check for properties) for `core` and views; Playwright attached over CDP to the real debug-built app's WebView2 for key flows (`pnpm e2e`, Windows only, ADR 0017); `cargo test` for the host. Architecture: dependency-cruiser contracts encoding the layer rules (ADR 0011).
- Pin Tauri, React, and PixiJS to compatible ranges; update deliberately.
- Documented exceptions to the app-code rules: the CLI (`packages/cli`) writes to stdout because that is its interface, so `no-console` is off there; dev scripts under `scripts/` may use `console`/`process.stdout`, and `scripts/check-env.mjs` runs the fixed literal `pnpm --version` through a shell on Windows only (pnpm is a `.cmd` shim there). None of this is app runtime code.
- TypeScript is pinned to 6.0.x (`~6.0.3`): TypeScript 7 has no stable JavaScript compiler API yet, and typescript-eslint (supports `<6.1.0`) and dependency-cruiser need it. Revisit when both support 7.
- Self-contained: the project must build and run for someone else (a friend) without global tools beyond the stated prerequisites (Node, pnpm, Rust, the OS build tools). All dev tools (eslint, prettier, dependency-cruiser, vitest, tsx, the Tauri CLI) are project-local dev dependencies run through `pnpm`; versions are pinned (`.node-version`, `engines`, `packageManager`, `rust-toolchain.toml`) and `pnpm check:env` checks them. Anyone who only runs the app needs nothing installed (ADR 0010); runtime helpers such as ffmpeg should eventually ship with the app (see `ideas.md`).

## Code

- Types everywhere; no `any` without a comment. Parse everything read from disk with zod; use plain readonly types internally.
- Public functions in `core/domain` and `core/app` have a one-line comment saying what, not how.
- No global mutable state. No singletons outside `bootstrap.ts`.
- Paths: never joined as strings in `core`; the host owns path handling. Text IO is UTF-8; normalize line endings when comparing text.
- Rust host: commands are thin and typed, no business rules; spawn with argument lists, never a shell; explicit `cwd` and scrubbed env; always a timeout.
- Time: take a `Clock`; store UTC; convert to local only at the UI edge.
- Names: files `kebab-case`, types `PascalCase`, events are past-tense nouns (`LessonCompleted`).

## Tests

- `core/domain`: test-first, pure unit tests, property tests where math is involved (XP monotonic, streak never negative, layout deterministic).
- `core/app`: tests with in-memory fakes of the ports.
- Host: integration tests against the real thing (temp SQLite file, real subprocess on a tiny script). The Node and Rust runner adapters share one contract suite.
- UI: component tests; flows via Playwright (`apps/desktop/e2e/`, `*.e2e.ts`, `pnpm e2e`, ADR 0017): each test file launches the app on a throwaway root (`QUESTIFY_E2E_HOME`, debug builds only) seeded with `examples/courses/hello-lists`, never touches the user's real data, and kills its whole process tree afterwards. No fixed sleeps: use `expect` and role/label locators. Screenshots at two window sizes are written to `apps/desktop/e2e/__screens__/` for review (git-ignored); committed visual baselines and component stories are parked in `ideas.md`. Snapshots are reviewed, not blindly updated.
- Shared helpers for tests live in `*.test-kit.ts(x)` files next to the tests: the import contracts treat them as test code (they may import dev dependencies) and vitest does not run them.
- Courses: every course in `examples/` and the user's library must pass `questify validate` including the self-check.
- Performance budgets are tests (`pnpm perf`, `docs/spec/performance.md`); each milestone adds the budgets listed there.
- No test touches the network or the user's real data directories.

## Platforms and CI

- CI runs lint, types, contracts, unit and host tests on Windows, Ubuntu, and macOS; a separate Windows job runs `pnpm e2e` (needs Python with pytest for the example lesson). `/verify` does not run e2e (slow); run `pnpm e2e` yourself for UI, host-command or theme changes. WSL is checked by hand before each milestone release.
- Anything platform-dependent (paths, processes, webview codecs) has a platform branch and a test that runs on that platform.
- Video support is recorded per platform under "Verified platforms" in `docs/spec/video-playback.md`.

## Quality gates for courses

Generated lessons must pass G1-G5 in `docs/spec/test-quality.md` before they are saved; the first lesson of each course needs G6 user approval.

## Formats

- `format_version` is an integer in every on-disk file. Bump on any breaking change; add a migration function and a test with an old fixture.
- TOML for config/metadata, Markdown for human text, JUnit XML for test results, SQLite for the event log.

## Dependencies

- Experience comes first: use well-made, maintained libraries where they make the app look and feel better (icons, command palette, resizable panes, motion) instead of hand-rolling. Elsewhere prefer the platform and stdlib. Every new runtime dependency needs a sentence of justification in the commit message.
- `core` may import only `zod`, a TOML parser, an XML parser, and small pure utilities. No DOM, no Tauri.
- Expected runtime deps: `react`, `pixi.js`, `motion`, `codemirror` (v6 packages: `@codemirror/state`, `view`, `commands`, `language`, `lang-python`; more language packages when a course needs them), `@replit/codemirror-vim` (Vim mode), `react-markdown` (lesson text; no raw HTML), `zod`, `smol-toml`, `fast-xml-parser` (JUnit results; its bundled validator is used, not the separate `fast-xml-validator`, which needs Node `Buffer` and breaks the webview), `@tauri-apps/api`. UI: `lucide-react` (icons), `react-resizable-panels` (panes), `cmdk` (command bar), `@fontsource-variable/inter` and `/jetbrains-mono` (bundled fonts). Rust: `tauri`, `rusqlite` (with the `bundled` feature: SQLite is compiled in, nothing to install), `notify`, `serde`, `serde_json` (the JSON payload of the event log), `tempfile` (the run folder), `windows-sys` (Windows job object, Windows only), `libc` (process group kill, Unix only), `tokio`, `tracing` + `tracing-subscriber` + `tracing-appender` (structured logging with a level that can change at runtime and daily file rotation; nothing in the standard library does this). Dev: `vitest`, `fast-check`, `@playwright/test` (e2e over CDP, no browser download), `dependency-cruiser`, `eslint`, `prettier`, `jsdom` + `@testing-library/react` + `@testing-library/user-event` + `@testing-library/dom` (render a screen and press real keys in tests, for UI behavior such as "Enter opens a lesson"; dev only, opted in per file with `// @vitest-environment jsdom`).

## Git

- Conventional Commits. Small commits. Branch per milestone (`m1-lesson-loader`).
- Never commit progress data, API keys, `.env`, learner workspaces, or media caches (see `.gitignore`).
- Docs change with the code that changes them.

## Docs and decisions

- Docs describe the project, not the people or the process. Say "the user", never a name or a quote; no approval narratives, dated sign-offs, or "who asked for what"; no personal machine, path, account or distro names (use generic examples such as `Ubuntu-24.04`); no mention of which tools wrote or reviewed the change. A decision is recorded as context, decision and consequences, not as a conversation.

- A decision that is expensive to reverse gets an ADR (`/new-adr`). Superseding an ADR means adding a new one and marking the old one `superseded by`.
- Ideas go to `docs/ideas.md`. Specs change only deliberately, in their own commit when possible.
