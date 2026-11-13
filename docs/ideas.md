# Ideas

Parking lot. Ideas are welcome; building them is a roadmap decision. Use `/idea <text>` to add one.

## How ideas move

`Inbox` -> (owner reviews) -> `Planned` (gets a roadmap milestone or step) -> done, or `Dropped` with a reason.
Agents: never build from this file unless the idea has been moved to `Planned` and has a roadmap step.

## Entry template

```
### Short title
- Why: what problem or fun it adds
- Touches: specs / modules likely affected
- Size: S / M / L
- Notes:
```

## Inbox

### Refresh the day at midnight
- Why: the streak and dock only recompute on Home mount or on a new event, so after midnight they stay stale on other screens until then
- Touches: core/app/Progress, shell (a day-change timer must go through the shared scheduler)
- Size: S
- Notes: M3.4 review, finding 7.

### Achievements and badges
- Why: milestone moments beyond XP (first perfect submit, 7-day streak, no-hint chapter)
- Touches: progression spec, pet reactions, dashboard
- Size: M
- Notes: rules as pure functions over events (extension point).

### Themes and pet skins
- Why: personalization; ship a default theme matching the owner's editor theme
- Touches: ui/theme, assets
- Size: S
- Notes: asset packs loaded by name.

### Obsidian / notes export
- Why: push lesson notes or the daily summary into the owner's notes vault
- Touches: adapters, app
- Size: S
- Notes: write Markdown files only; no vault-specific coupling.

### Local model support presets
- Why: offline hints with a local model
- Touches: ai-providers spec
- Size: S
- Notes: mostly covered by the OpenAI-compatible adapter; add presets and docs.

### Mutation-based test checks
- Status: **promoted** into the core as gate G3 (docs/spec/test-quality.md, roadmap M13).

### Docker test backend
- Why: real isolation for running lesson code
- Touches: test-runner
- Size: M

### Study sessions with a timer
- Why: focus blocks that feed the heatmap and daily summary
- Touches: progression, ui
- Size: S

### More lesson kinds
- Why: quiz, flashcards, code-reading, debugging-a-failing-program
- Touches: lesson-format
- Size: M


### Batch course-library reads over IPC
- Why: loading a course makes about 8 host calls per lesson; hundreds of lessons would flood IPC and the blocking pool
- Touches: CourseRepo port (add a "read many" call), src-tauri/src/courses, CourseLibrary
- Size: S
- Notes: measure first; a lesson-bundle call (all files of one lesson in one round trip) is the likely shape.

### Component stories and visual/flow tests for screens
- Why: conventions.md asks for component stories, visual tests at two window sizes, and Playwright flows; the screens so far (Library, shell) are covered by jsdom component tests only
- Touches: apps/desktop tooling (Storybook or equivalent, Playwright against the Tauri window), docs/conventions.md
- Size: M
- Notes: decide when the second real screen lands (roadmap M2.4 Quest); CI (M14.1) should run them.

### Skills radar view
- Why: a radar chart of skill domains (like the life-area radar in gamified Notion dashboards) shows strengths and gaps at a glance
- Touches: skill-tree spec (a projection of skill XP per domain), a new view id for layouts, Stats and Home
- Size: S
- Notes: pure projection over `SkillXPGained`; canvas or SVG. Needs M9.1 (skill XP) first. Source of the idea: the 2026-11-13 design pin (gamification dashboard).

### Image slots: portrait, card art, backgrounds
- Why: character portrait, picture cards per course or goal, and a background make the workstation feel personal (the pin's dashboards lean on art)
- Touches: theme format v2, `UserSpace` port (read an asset), host asset command, CSP (`img-src` gains `blob:`), a shared `ArtSlot` view, contrast rules (a mandatory scrim behind text)
- Size: M
- Notes: plan proposed 2026-11-13 together with the theme format change (see the M3.5 proposal in the roadmap discussion). Only local files from the theme folder; no remote URLs; raster formats only at first.

### Richer theme tokens (theme format v2)
- Why: today a theme is 10 colors, 2 fonts and 2 radii; glass, depth, density, a display font, heat and state ramps and art slots need named tokens
- Touches: `formats/theme.ts` (v1 to v2 migration), `theme/css-vars.ts`, design-language spec, customization spec, shipped themes
- Size: M
- Notes: additive, every new token defaults to today's look; no free-form CSS. Plan proposed 2026-11-13; waits for owner approval and an ADR.

### Beyond learning: other life domains (habits, mood, goals)
- Why: if questify proves itself for learning, the owner may want to capture other parts of life in the same game
- Touches: event-type registry, projections per domain, XP sources and provenance (tested vs self-reported), skill domains, mods
- Size: L
- Notes: **not now** (owner, 2026-11-13: for now questify is learning only). Keep the foundations open instead of building it: reserve a namespace for non-learning event types (`<domain>.<Type>`), keep `skills.domain` free-form, keep views, dock items and rail screens data-driven registries. XP from self-reported data would need its own caps and a visible provenance label, so a self-score can never inflate tested progress.

## Planned

### Ship ffmpeg/ffprobe with the app
- Status: **planned** in roadmap M8.1 and M14.2 (owner approved 2026-11-12).
- Why: self-contained feel; a friend installs the app and video import just works, no PATH setup
- Touches: video-playback spec, M8.1 (import pipeline), M14.2 (installers), Tauri sidecar config
- Size: M
- Notes: bundle an LGPL build as a Tauri sidecar (check codec licensing, H.264 encoder choice) and keep "use system ffmpeg" as an override. Needs an ADR before M8.

### Built-in quest editor: Vim mode and animated cursor
- Status: **planned** in roadmap M2.4 (owner approved 2026-11-12).
- Why: small practices and tasks are nicer in the embedded editor than jumping to Zed; Zed stays for large end-to-end/boss projects
- Touches: M2.4 (quest screen), docs/spec/design-language.md
- Size: M
- Notes: CodeMirror 6 with `@replit/codemirror-vim` and a smooth-caret layer, both settings. "Open in Zed" (and `zed --wsl`) stays available but is not the default flow.

## Dropped

(none yet)
