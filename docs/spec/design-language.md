# Design language: the workstation

Status: spec. Goal: sleek, minimal, intuitive, and clearly a game tool, not a website.

## Identity

A calm, dense **workstation** with a game layer on top, closer to a DAW or a game's inventory screen than to a web page. Neutral dark surfaces, one accent color, crisp type, and rewards that feel earned. Quiet by default; loud only on achievements.

## Shaped by files

Everything in the shell (tokens, pane layout, rail, dock, keys, pet skin) is data in user space, shipped as default files and editable by an agent with live reload and a last-good fallback. See `customization.md`. Design decisions in this document describe the defaults.

## Hard rules (what makes it not a webapp)

1. **Fixed viewport.** No page scrolling, no hero sections, no marketing layout. Content scrolls only inside panes.
2. **Docked panes.** The shell is panes the user can resize, collapse, and rearrange (saved layouts: Study, Review, Map). No stacked white cards.
3. **Canvas for the world.** Roadmap, skill tree, pet, and reward effects are drawn on a WebGL canvas with camera, zoom, and glide. Not DOM boxes with lines.
4. **Keyboard first.** Command bar (`Ctrl+K`) reaches everything; every action has a key; mouse is optional.
5. **No spinners-as-UI.** State changes animate; loading uses skeleton shimmer under 300 ms or progress with meaning.
6. **Sound optional.** Subtle UI ticks and reward cues, off by default, one switch.

## Shell layout

```
+------+--------------------------------------------------+-----------+
| rail |  stage (current view)                            | inspector |
|      |                                                  |           |
| Home |   lesson: instructions | editor | tests          |  hints    |
| Quest|   video: player + chapter timeline               |  skills   |
| Map  |   map / tree: full-bleed canvas                  |  source   |
| Tree |                                                  |  notes    |
| Lib  |                                                  |           |
+------+--------------------------------------------------+-----------+
| dock: XP ring . level . streak . today's quest . pet . command hint  |
+-----------------------------------------------------------------------+
```

- **Rail** (left, icons + labels on hover): Home, Quest (current lesson), Map (roadmap), Tree (skills), Library, Stats, Settings.
- **Stage**: one primary view, split into panes where useful.
- **Inspector** (right, collapsible): contextual: hints (with XP cost), skills this lesson advances, source pointer and provenance, notes.
- **Dock** (bottom): always-visible HUD: XP ring, level, streak flame, today's quest, the pet, and key hints.
- **Window chrome** (ADR 0014): no native title bar. A slim title bar in the theme's background holds the drag region, the context title and minimize/maximize/close; it should read as part of the surface, like Zed. Few visible buttons: actions live behind the command bar and keys, not toolbars.
- **Editor**: small practices use the built-in editor as the default (Vim mode and an animated caret as settings; the caret animates only through the shared scheduler and is a plain caret under reduce-motion, per `motion.md`; the Vim block cursor glides the same way as the thin one). Large end-to-end and boss projects are meant for the user's main editor via "Open in Zed" (host path, or `zed --wsl` for the Linux target).

## Tokens

- Color: near-black base (`#0e0f12` family), 3 surface steps (`surface`, `surface2`, `surface3`), text, muted, one accent (user-selectable from 5), semantic success/warn/danger, heat ramp, and per-state node colors. Dark and light palettes both ship; the setting is `system` (default, follows the OS live), `light` or `dark` (ADR 0014). All colors come from tokens, never literals.
- Type: a clean sans for UI, a mono for code and numbers (tabular figures for XP).
- Grid: 4 px base, 8 px rhythm. Radii small (4-8 px). 1 px hairlines; depth from layer color, not shadows. The one exception is the opt-in **liquid glass** look (ADR 0015): translucent blurred surfaces with a lit edge and a soft shadow, only through the theme's `glass` tokens, always with a flat fallback (setting `glass: off`, the OS reduced-transparency preference, or the frame-time fallback in `motion.md`). Shipped themes are flat.
- Icons: one consistent line set. Pixel art is reserved for the pet and small reward glyphs.

## One place

Everything happens in the one window. Where a lesson runs (Windows or a Linux distro, ADR 0013) is a small badge on the lesson, never a mode the user switches into. `Continue` on Home resumes the last lesson wherever it runs: the app starts what it needs, shows status inline, and lands on the same quest screen. No terminals, no console windows flashing, no separate app windows per environment; the only second window is the optional "Open in Zed". Failures say what to do next (Settings > Health), in plain words.

## Gamification principles

- Rewards are **informational first**: XP breakdown shows why; levels and tiers show what unlocks.
- **Juice with restraint**: every reward has an anticipation (brief), a hit (count-up, burst), and a settle. Repeats get shorter. Reduce-motion replaces all with instant state.
- Progress is **spatial**: the map and tree are places you move through; completing a node moves the camera and lights edges.
- **Kind rules** carry over from the vision: no guilt, rest days, hints never drop a level.

## Interaction

- Focus is always visible; tab order follows panes.
- Undo for destructive actions; confirmations only for irreversible ones (reset workspace, delete course).
- Drag to resize panes, double-click a divider to reset; layout persists per mode.
- Empty states say the next action ("Add a source to start a course").

## Accessibility

Contrast AA on tokens, no color-only states (icon + label), reduce-motion honored, font scaling, screen-reader labels on interactive elements. Canvas views expose a parallel list view (`Tab` toggles) for keyboard and assistive tech.

## Performance budget

60 fps on integrated graphics at 1080p for map and tree with 500 nodes; cold start under 2 s; input latency under 50 ms in the editor. Canvas redraws only when the camera or state changes.
