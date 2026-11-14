# Architecture Decision Records

One short file per decision that is expensive to reverse. Status flow: `proposed` -> `accepted` -> (`superseded by NNNN`).

## Template

```
# NNNN - Title

Status: proposed | accepted | superseded by NNNN
Date: YYYY-MM-DD

## Context
What forces are at play, what is the problem.

## Decision
What we will do, stated plainly.

## Consequences
What gets easier, what gets harder, what we must now do or watch.

## Alternatives considered
Short list with why not.
```

## Index

| ADR | Title | Status |
|---|---|---|
| [0001](0001-python-and-textual.md) | Python and Textual for the app | superseded by 0010 |
| [0002](0002-hexagonal-layers-and-import-contracts.md) | Hexagonal layers enforced by import contracts | accepted (amended by 0011) |
| [0003](0003-files-as-contracts.md) | Courses, lessons, roadmaps as versioned plain files | accepted |
| [0004](0004-event-log-progress.md) | Event log as the source of truth for progress | accepted |
| [0005](0005-source-pointers-provenance.md) | Sources by pointer, with provenance labels | accepted |
| [0006](0006-junit-xml-test-results.md) | JUnit XML as the test result contract | accepted |
| [0007](0007-video-via-mpv-and-graphics-ladder.md) | Video via mpv and a terminal-graphics ladder | superseded by 0010 |
| [0008](0008-dynamic-xp-and-skill-tree.md) | Dynamic XP and a skill tree from the event log | accepted |
| [0009](0009-agent-agnostic-tools-prompts-validators.md) | Agent-agnostic tools, prompts, and validators | accepted |
| [0010](0010-gui-tauri-workstation.md) | Native GUI workstation built with Tauri | accepted |
| [0011](0011-typescript-core-rust-host.md) | Pure TypeScript core, thin Rust host | accepted |
| [0012](0012-agent-shapeable-shell.md) | Agent-shapeable shell with a protected core | accepted |
| [0013](0013-execution-targets-host-and-linux.md) | Execution targets: host and Linux (WSL) | accepted |
| [0014](0014-frameless-window-and-theme-modes.md) | Frameless window and light/dark/system themes | accepted |
| [0015](0015-theme-format-v2-and-liquid-glass.md) | Theme format v2 and the liquid glass option | accepted |
| [0016](0016-theme-folders-and-image-art-slots.md) | Theme folders and image art slots | accepted |
| [0017](0017-real-webview-e2e-via-cdp.md) | Real-WebView end-to-end tests over CDP | accepted |
