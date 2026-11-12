# Screens and keys

Desktop app (Tauri). Layout and look: `design-language.md`. Minimum window 1100x700; below that, the inspector auto-collapses. Reduce-motion and theme tokens apply everywhere.

## Global keys

| Key | Action |
|---|---|
| `Ctrl+K` | command bar (go to screen, run command, switch course, search anything) |
| `Ctrl+1..6` | rail destinations |
| `Ctrl+B` / `Ctrl+J` | toggle inspector / bottom panel |
| `?` | keys for this screen |
| `Esc` | back / close |
| `Ctrl+Shift+Z` | open the lesson workspace in Zed |
| command bar: `Customize...`, `Undo customization`, `Reload user space` | see `customization.md` |

## Screens

**Home.** Today at a glance: XP ring, level, streak and rest days, heatmap, "Continue" quest card, daily summary, pet. Keys: `Enter` continue, `L` library.

**Quest (lesson).** Panes: instructions (Markdown), editor (CodeMirror, tabs for `edit` files), tests/results. Inspector: hints with cost preview, skills, source pointer. Keys: `Ctrl+Enter` run, `Ctrl+Shift+Enter` submit, `H` hint, `T` test source/failure detail, `X` reset workspace (confirm), `[` `]` previous/next lesson, `Ctrl+S` save. Auto-run on save is a setting (off by default).

```
+--------------------------------------------------------------+
| Return a new list              Lv 7   340/500   streak 12    |
+----------------+---------------------------+-----------------+
| instructions   | grow.py (editor)          | hints  (-15 xp) |
|                |                           | skills          |
|                +---------------------------+ source          |
|                | tests: v v x o            |                 |
+----------------+---------------------------+-----------------+
```

**Video quest (chapter lesson).** Player pane with a chapter timeline (segments as quests, completed ones lit), bounded playback of the current chapter, speed, captions from the transcript, and "Go to practice". Practice then opens as the normal Quest view. Details: `video-playback.md`.

**Results.** After submit: pass/fail, XP breakdown (base, bonus, hint penalties), skill XP gains, level-up/tier-up effects, "next quest". Pet reaction.

**Hint modal.** Tiers, cost, XP after, daily cap status, "no hint source available". Confirm key required; `Esc` costs nothing.

**Map (roadmap).** Full-bleed canvas per `roadmap-format.md`: lanes, critical path, zoom, minimap, search, edit mode, skill overlay, AI draft as diff. `Tab` toggles list view.

**Tree (skills).** Full-bleed canvas per `skill-tree.md`: domains as branches, tiered nodes, details on select, "next best quest". `Tab` toggles list view.

**Library.** Courses with progress, provenance badges, quality badges (verified / pilot-approved / needs-human), sources and licenses. New course opens the maker.

**Stats.** Totals, longest streak, XP per week, per-course progress, weakest lessons, provenance mix.

**Settings.** Provider selection and check, editor (embedded or Zed), theme and accent, reduce motion, sound, auto-run on save, day rollover hour, library and workspace paths, video options. Applies immediately where possible.

**Course maker.** Source intake, outline review with approve/edit, drafting progress, gate results table, save. See `course-maker.md`.

## Components

`XPRing`, `Heatmap`, `TestList`, `CodeEditor`, `ChapterTimeline`, `VideoPlayer`, `MapCanvas`, `TreeCanvas`, `PetCanvas`, `Toast`, `ProvenanceBadge`, `QualityBadge`, `KeyHints`, `CommandBar`, `PaneGrid`. Each receives plain view-models from `core` services. Each has a story in the component gallery (Storybook or equivalent) and a visual test.

## Robustness

Never crash on service errors: show a toast with a friendly message and log detail. Handle window resize at any time. Long work runs off the UI thread (host commands are async with cancellation). Large outputs are truncated with "show more".
