# 0007 - Video via mpv and a terminal-graphics ladder

Status: superseded by 0010
Date: 2026-11-12

## Context
Videos must play inside the terminal at decent quality. Terminals differ: Kitty graphics, Sixel, iTerm2 images, or only text. Zed's terminal support is unconfirmed. Widget-based Sixel inside Textual is too slow for streaming.

## Decision
mpv renders, questify controls it through JSON IPC. Output follows a ladder: kitty-inline, sixel-inline, theater takeover, tct half-blocks, companion window. Detection is advisory; `tools/terminal_lab.py` is the ground truth. The UI always shows the active mode. Recommended reference terminal: WezTerm (all platforms). Videos are never downloaded by questify.

## Consequences
- Real pixels where supported; honest degradation elsewhere.
- mpv and ffmpeg become external dependencies, checked by `questify doctor`.
- A manual terminal x OS test matrix is required; some paths cannot be CI-tested.
- If Zed's terminal lacks graphics, the user gets tct or companion in Zed and full quality in a graphics terminal.

## Alternatives considered
- Own decoder/renderer in Python: slow, large effort, no benefit over mpv.
- Textual image widgets per frame: too slow for Sixel.
- External player only: rejected: does not meet the one-window requirement.
