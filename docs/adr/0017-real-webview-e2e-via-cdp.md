# 0017 - Real-WebView end-to-end tests over CDP

Status: accepted
Date: 2026-11-14

## Context
Unit and component tests run in jsdom and Node. They cannot see the real CSP, the real WebView, the host commands, SQLite or the files a run produces, and a whole class of failures only appears there (a managed-state registration missing from the host, an image blocked by the CSP, a theme command that does nothing in one color mode). The WebDriver route for Tauri needs a separate driver per platform. WebView2 on Windows can instead be attached to directly with the Chrome DevTools Protocol.

## Decision
1. **Real app, real WebView.** The e2e suite starts the debug-built `questify.exe` (`pnpm tauri build --debug --no-bundle`, which embeds the built frontend) with `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=<free port>` and attaches Playwright with `chromium.connectOverCDP`. No browser is downloaded (`PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1` at install).
2. **Isolation is mandatory.** A run never reads or writes the developer's real config, data, logs, library or workspace. Debug builds of the host honor `QUESTIFY_E2E_HOME=<absolute folder>`: config, data, logs and the home folder (library and workspace) move to `<folder>/{config,data,logs,home}`. Release builds ignore the variable (the decision is a pure function of `cfg!(debug_assertions)`, with a unit test for both cases). The test harness also points `WEBVIEW2_USER_DATA_FOLDER` into the same folder, so the WebView profile is private and a running copy of the real app is unaffected. Every test file gets a fresh temporary folder seeded with a copy of `examples/courses/hello-lists`.
3. **Process hygiene.** Every launch is recorded; teardown (per test file and a global teardown) kills the whole tree of processes it started (`taskkill /T /F`), identifies stragglers by the private folder in their command line, and fails if anything of the run is left. Processes the run did not start are never touched.
4. **Scope.** Windows only for now (WebView2). macOS and Linux e2e is future work and needs a different attachment mechanism (WebKit has no CDP). A separate CI job runs it; `/verify` does not, because it is slow.
5. **Dependencies.** One dev dependency, `@playwright/test`. No new runtime dependency and no change to the app's capabilities, CSP or commands.
6. **Output.** Review screenshots go to `apps/desktop/e2e/__screens__/` (git-ignored). There are no committed screenshot baselines yet.

## Consequences
- Real flows (first run, quest, restart, themes, hostile assets) are covered where bugs actually occur.
- The host gains one small debug-only seam; it must stay out of release builds (noted in `docs/architecture.md`).
- The suite needs a debug build (about a minute cold, seconds when warm) and Python with pytest on `PATH` for the example lesson.
- Window-size screenshots resize the real window through CDP.

## Alternatives considered
- **tauri-driver / WebDriver:** a driver binary per platform and a slower, flakier protocol for the same coverage.
- **Playwright against the Vite dev server in a browser:** no host commands, no real CSP, a different engine; it would test a page, not the app.
- **Mocking the host in the page:** that is what the component tests already do.
