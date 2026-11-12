# Customization and mods

Status: spec. Decision record: ADR 0012. Goal: any coding agent can reshape the app on request while the core mechanisms stay intact.

## Protected core vs user space

| Protected core (compiled in; changed only by code + spec + ADR) | User space (files; agent-editable) |
|---|---|
| event log, projections, XP rubric and awards, levels, streaks | themes (colors, type, spacing, radii, motion tokens) |
| file formats, loaders, validators, migrations | layouts (pane trees, rail items, dock items, default screens per mode) |
| test runner, workspace handling, quality gates | key bindings and custom commands (macro of existing commands) |
| AI provider port, hint pricing and leak guard | skins: pet sprites, sound packs, reward-effect presets |
| video import pipeline, health checks | mods: extra widgets, panels, dock items, stats views, commands |
| security: capabilities, CSP, sandbox | |

## Folder (OS config dir, `questify-app/`)

```
AGENTS.md          generated on every launch from the live schemas; never stale
settings.json      UI settings (accent, reduce motion, sound, active layout/theme/skin)
keys.json          key bindings
themes/*.json      token sets
layouts/*.json     pane trees
skins/<id>/        pet.toml + sprites, sounds/, effects.json
mods/<id>/         mod.json + index.js (+ assets)
history/           automatic snapshots (last 20) for undo
```

All JSON files carry `$schema` (generated from the zod schemas) so editors and agents validate while writing.

## The five layers

1. **Themes.** Token overrides only. A theme can never remove focus rings or drop contrast below AA; the loader warns and clamps.
2. **Layouts.** A tree of panes (`split`, `tabs`, `view`) referencing built-in views by id (`lesson`, `editor`, `tests`, `video`, `map`, `tree`, `heatmap`, `xpRing`, `pet`, `inspector`, ...) or mod widgets. Rail and dock contents are lists of ids. Several layouts can exist; one per mode (Study, Review, Map).
3. **Keys and commands.** Bind keys to command ids. Custom commands are sequences of existing commands with optional arguments; no code.
4. **Skins.** Swap the pet, sounds, and reward effect presets (which catalog effects play, durations, intensity). Effects are chosen from the motion catalog (`motion.md`), not new code.
5. **Mods.** Sandboxed code for things the first four cannot express.

## Mods

`mod.json`:

```json
{
  "id": "focus-timer",
  "name": "Focus timer",
  "version": "0.1.0",
  "api_version": 1,
  "entry": "index.js",
  "permissions": ["read:progress", "read:lesson", "events:subscribe", "ui:dock", "ui:panel"],
  "contributes": { "dock": ["timer"], "panels": ["timer-panel"], "commands": ["timer.start"] }
}
```

- **Runtime.** Each mod runs in a sandboxed iframe (or worker) served from a private origin. CSP blocks network, no access to the parent window, no Tauri IPC. It talks to the host over a postMessage RPC. The host renders mod UI into the slot rectangle it was given.
- **API v1 (read-only view-models + intents).** `progress` (xp, level, streak, today), `lesson` (current lesson metadata, status), `skills` (tiers), `roadmap` (node states), `events.subscribe` (derived view events like `LessonCompleted`, `SkillTierReached`, never raw store access), `theme` tokens, `storage` (mod-private key-value, size capped), `ui.toast`, `ui.registerCommand`. Intents: `openScreen`, `startLesson`, `runTests`, `playEffect(name)`. The core validates each intent.
- **Permissions** are declared in `mod.json`, checked per call, and shown to the owner on first enable. No permission exists for writing events, changing XP, files outside mod storage, network, or running processes.
- **Versioning.** `api_version` is checked at load; incompatible mods are disabled with a message, never half-loaded.
- **No build step.** Mods are plain ES modules and CSS so an agent can write them directly.

## Reload pipeline

File change (host watcher) -> validate (schema, permissions, `api_version`, asset existence) -> stage -> swap in one frame -> on success take a snapshot to `history/`. On any failure: keep the last good version, show a toast with the error, and write it to `errors.log` and the debug panel. A mod that crashes three times in 60 seconds is disabled until the owner re-enables it.

## Tools

- `questify-app check [path]` validates everything in user space (exit codes 0/1/2), same code path as the loader.
- `questify-app ls` lists layouts, themes, skins, mods and which are active.
- `questify-app skill` prints the full agent guide (same as `AGENTS.md`).
- In-app command **Customize...** opens the config dir and offers a ready-to-paste prompt (and, if a provider is configured, runs it headlessly with the config dir as the only working directory). **Undo customization** restores the previous snapshot.

## Defaults are examples

The shipped look is stored as ordinary default files (theme, layout, skin) that are copied to user space on first run, never edited in place. Agents learn the format by reading them.

## Testing

- Schema fixtures: valid and invalid themes, layouts, keys, mod manifests.
- Reload tests: broken edit keeps last good; fixed edit applies; snapshot and undo work.
- Sandbox tests: a hostile mod tries `fetch`, `window.parent`, Tauri IPC, `localStorage` of the host, writing events; all must fail.
- API contract tests per version; permission denial tests.
- Accessibility clamps: a theme with low contrast gets clamped and warned.
- Acceptance: an agent builds two example mods (focus timer dock item; weekly XP panel) from `AGENTS.md` alone, and they pass `check`.
