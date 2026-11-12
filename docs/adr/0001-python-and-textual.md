# 0001 - Python and Textual for the app

Status: superseded by 0010
Date: 2026-11-12

## Context
The app is a full-screen terminal application with many screens, animation (a pet), a graph view (roadmap), a heatmap, background work (test runs, AI calls, file watching), and a long tail of future ideas. It will be built mostly by coding agents under human review, on Windows 11, and must stay easy to extend. Candidates: Python + Textual, TypeScript + Ink (or OpenTUI), Rust + Ratatui, Go + Bubble Tea.

Facts considered: Claude Code itself is TypeScript with React and a forked Ink on Bun, which shows the TypeScript route works and that models are strong in it. Stock Ink has a frame-rate cap and weighs more at runtime; some projects have moved to other renderers for that reason. Textual is a batteries-included Python framework: CSS-like styling, a built-in animation system, a widget library, async workers, a developer console, a headless test pilot, and SVG snapshot testing; it runs on Windows. Rust and Go give single binaries and top performance but slower iteration and more UI plumbing, and this app is not performance-bound.

## Decision
Python 3.12+ with Textual for the UI, `uv` for project management, pydantic v2 for file formats, stdlib SQLite for storage.

## Consequences
- Fast iteration and a large built-in widget set; layout and styling in CSS reduces custom rendering code.
- UI changes are verifiable by agents through Pilot and snapshot tests, which matters for vibe-coded work.
- Python is a natural fit for subprocess test running, SQLite, and AI adapters.
- Distribution needs Python (`uv tool install`), not a single binary. Acceptable for a personal tool.
- Textual releases quickly: pin a compatible range and upgrade deliberately.
- Because UI, core, and adapters are separated (ADR 0002) and formats are files (ADR 0003), a later rewrite of the UI in another language does not require rewriting content or data.

## Alternatives considered
- **TypeScript + Ink/OpenTUI**: strongest "same as Claude Code" argument, good model familiarity; fewer built-in widgets, more to build for tables/graphs/testing, runtime overhead.
- **Rust + Ratatui**: excellent performance and single binary; slower to vibe-code safely, manual animation and widget work, overkill for this load. Could host a future high-performance component.
- **Go + Bubble Tea**: great ecosystem and single binary; Elm-style update loops grow large, fewer batteries than Textual.
