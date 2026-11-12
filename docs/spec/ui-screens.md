# Screens and keys

Desktop app (Tauri). Layout and look: `design-language.md`. Minimum window 1100x700; below that, the inspector auto-collapses. Reduce-motion and theme tokens apply everywhere.

## Global keys

| Key | Action |
|---|---|
| `Ctrl+K` | command bar (go to screen, run command, switch course, search anything) |
| `Ctrl+1..9` | rail destinations in the order of the layout's `rail` list (7 today); works also while a text field has focus |
| `L` | go to the Library (not while typing, not with the command bar open) |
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

*Built in M1.4:* a keyboard-driven tree of courses and their lessons, read from the configured library folders. A course row shows title, summary, version, language, lesson count and "Needs attention" when anything in it fails validation; a lesson row shows kind, difficulty, minutes, XP and execution target (host or linux), and "Not started" until progress exists (roadmap M3). Problems are listed in plain words under the row (file, field, message). Lessons are read when a course is opened. Keys: `Up`/`Down`/`Home`/`End` move, `Right`/`Left` open and close a course (`Left` on a lesson goes to its course), `Enter` or `Space` toggles a course or starts a lesson (a lesson that failed to load cannot be started), `R` reads the library again, or the reload button. An empty library says where to put courses. Provenance and quality badges, sources and licenses, and progress come with their milestones.

**Start screen (interim).** The spec's first screen is Home. Until Home exists (roadmap M3.4) the app opens on the Library, the one screen with real content. The Library stays mounted while another screen shows, so it keeps its place.

**Quest placeholder (M1.4).** `Enter` on a lesson opens the Quest screen with the lesson's title and chips, the README as plain text in the lesson pane, and the editor and tests panes as labelled placeholders (the real screen is roadmap M2.4). `Esc` or the Back button returns to the Library; a lesson that cannot be opened shows why.

**Stats.** Totals, longest streak, XP per week, per-course progress, weakest lessons, provenance mix.

**Settings.** Provider selection and check, editor (embedded or Zed), theme and accent, reduce motion, sound, auto-run on save, day rollover hour, library and workspace paths, video options. Applies immediately where possible.

**Course maker.** Source intake, outline review with approve/edit, drafting progress, gate results table, save. See `course-maker.md`.

## Components

`XPRing`, `Heatmap`, `TestList`, `CodeEditor`, `ChapterTimeline`, `VideoPlayer`, `MapCanvas`, `TreeCanvas`, `PetCanvas`, `Toast`, `ProvenanceBadge`, `QualityBadge`, `KeyHints`, `CommandBar`, `PaneGrid`. Each receives plain view-models from `core` services. Each has a story in the component gallery (Storybook or equivalent) and a visual test.

## Robustness

Never crash on service errors: show a toast with a friendly message and log detail. Handle window resize at any time. Long work runs off the UI thread (host commands are async with cancellation). Large outputs are truncated with "show more".
