# 0014 - Frameless window and light/dark/system themes

Status: accepted
Date: 2026-11-12
Amends: 0010 (native window), `spec/design-language.md`

## Context
The owner wants the window to look like Zed: no native title bar, minimal chrome, blended with the theme. The owner also wants light, dark and system themes from the start, not as a late option. The M0.2 spike verified the frameless window (undecorated, resizable, resize and maximize work) and the theme switch (a `data-theme` override and `prefers-color-scheme` for system). The automatic checks passed; the owner then tried the spike by hand and reported that it works (2026-11-12, not itemized: title-bar drag, edge resize, snap and the live OS theme switch were on the checklist).

## Decision
- The main window has `decorations: false`. The shell draws its own title bar from theme tokens: a drag region, the app/context title, and minimize, maximize and close buttons. Double-click on the drag region toggles maximize. On macOS the shell uses the overlay title bar style so the native traffic lights stay.
- Themes are token sets (data, per ADR 0012). The setting is `theme = "system" | "light" | "dark"`, default `system`. `system` follows the OS and updates live. A forced theme sets `data-theme` on the root; `system` removes it. All colors still come from tokens only.
- The title bar and window buttons are part of the declarative shell (roadmap M0.4); they use tokens, so every theme and skin restyles them.

## Consequences
- No native snap-layout flyout on the maximize button on Windows 11 (custom buttons); keyboard and drag snapping still work as tested.
- We own window-control accessibility: focusable buttons with labels, visible focus, `Alt+Space` system menu is not provided in v1.
- Linux window managers differ; the CI/manual matrix covers it (roadmap M14).
- Two palettes to keep at AA contrast (checked in M14.5's accessibility pass, and by a token contrast test in M0.4).

## Alternatives considered
- Native decorations: simplest and accessible, but not the owner's wanted look.
- Dark only for now: cheaper, but the owner asked for all three and the token system makes it nearly free if done first.
