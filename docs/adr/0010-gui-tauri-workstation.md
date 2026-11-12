# 0010 - Native GUI "workstation" built with Tauri

Status: accepted
Date: 2026-11-12
Supersedes: 0001 (Python and Textual), 0007 (video via mpv and a terminal-graphics ladder)

## Context
The owner wants everything in one place: lessons, code, tests, video, roadmap, skill tree, pet. Terminal video was a workaround and needed a per-terminal quality ladder. Zed cannot host custom UI: extensions are WebAssembly and add languages, themes, debuggers, MCP servers and similar, not panels. Embedding would mean forking Zed. No code exists yet, so changing course is free.

## Decision
Build a desktop app with **Tauri 2**: a Rust host plus a TypeScript front end in the system webview. It is a native window the owner docks beside Zed.

- The UI is a fixed-viewport **workstation** (docks, panes, command bar), not a scrolling website. Design rules: `docs/spec/design-language.md`.
- Text-heavy views use the DOM. Graph and game views (roadmap, skill tree, pet, effects) are drawn on a **WebGL canvas (PixiJS)**.
- Video is an HTML5 `<video>` inside the app. Imported videos are checked for webview-safe codecs and transcoded to H.264/AAC with ffmpeg when needed. mpv in its own window is the fallback.
- Code is edited in an embedded **CodeMirror 6** editor. "Open in Zed" (`zed <path>`) stays available, with two-way file sync.
- Not a web app: no server, no browser, no accounts, no telemetry; assets and data are local.

## Consequences
- One window for the whole loop; video quality stops depending on the terminal.
- Animation and design freedom are far higher than in a terminal.
- Cost: the Textual-era UI specs and the terminal video lab are retired. The core ideas (formats, events, XP, skills, gates, prompts, tools) carry over.
- Webview differences matter: WebView2 (Windows), WKWebView (macOS), WebKitGTK (Linux). Video codec support is weakest on Linux and must be verified in the spike (roadmap M0.2).
- WSL: the app runs on the Windows host. Verified in the M0.2 spike; lessons can run inside WSL as an execution target (ADR 0013).
- Needs Rust toolchain and Node to build; users of the app need neither.

## Alternatives considered
- Keep the TUI: less work, but video and design ceilings stay low.
- GPUI standalone: Zed-like feel, but pre-1.0 and git-pinned, no video story, Rust everywhere.
- Electron: all TypeScript and consistent codecs, but heavy; Tauri's smaller footprint wins.
- Embed in Zed: not possible without forking.
