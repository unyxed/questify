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

## Planned

(none yet)

## Dropped

(none yet)
