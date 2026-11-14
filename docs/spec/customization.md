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
settings.json      UI settings (today: theme mode, theme per scheme, layout, reduce motion, editor; later: accent, sound, skin)
keys.json          key bindings
themes/*.json      token sets (flat form)
themes/<name>/     folder form: theme.json + assets/ (images for the art slots); wins over a flat file of the same name
layouts/*.json     pane trees
skins/<id>/        pet.toml + sprites, sounds/, effects.json
mods/<id>/         mod.json + index.js (+ assets)
history/           automatic snapshots (last 20) for undo
```

All JSON files carry `$schema` (generated from the zod schemas) so editors and agents validate while writing.

## File formats, version 1 (implemented in M0.4)

The zod schemas in `packages/core/src/formats/{settings,theme,layout}.ts` are the source of truth; this is the human summary. Unknown keys are rejected (typos are errors, not silent). `format_version` must be `1` (settings, layouts) or, for themes, `1` or `2` (ADR 0015; version 1 themes are migrated in memory and never rewritten); a newer version is refused with a clear message. A `$schema` key is allowed. Theme and layout names are file names (`[A-Za-z0-9][A-Za-z0-9_-]{0,63}`), never paths, and Windows device names (`con`, `nul`, `com1`, ...) are refused.

**`settings.json`** (every field optional; `{}` is valid): `theme` = `"system"` (default, follows the OS live) | `"light"` | `"dark"`; `themes` = `{ "light": "<theme file>", "dark": "<theme file>" }` (defaults `default-light`, `default-dark`); `layout` = layout file name (default `study`); `reduceMotion` = `"system"` (default) | `"on"` | `"off"`; `glass` = `"auto"` (default: the theme decides, and the OS reduced-transparency preference turns glass off) | `"off"` (always flat). Accent choice, sound and skin come with later milestones. `editor` = `{ "vim": false, "animatedCaret": true }` (M2.4; both keys optional; `vim` turns on Vim keys in the built-in quest editor, `animatedCaret` makes its caret glide, and the caret is a plain one under reduce-motion whatever this says; the gliding caret is not used together with Vim mode, which draws its own cursor; also changeable from the command bar). Adding this optional, defaulted key needs no `format_version` bump.

**`themes/<name>.json`**: `name`, `scheme` (`"light"` | `"dark"`), `colors` (all required, `#rgb` or `#rrggbb`): `bg`, `surface`, `line`, `text`, `muted`, `accent`, `focus`, `success`, `warn`, `danger`; `font` (`ui`, `mono` CSS font-family lists); `radius` (`sm`, `md`, pixels 0 to 32). Each color becomes a CSS variable `--color-<token>`, plus `--font-ui`, `--font-mono`, `--radius-sm`, `--radius-md`.

**Theme format 2 (ADR 0015).** Everything below is optional; an absent token takes the default shown, so a version 1 file and a version 2 file without these groups look identical. `colors.surface2`, `colors.surface3` (default: `surface` mixed up to 6% and 12% toward `text`, reduced as far as needed to keep `text` and `muted` at 4.5:1 on it, so a derived step never warns; a step the theme gives itself is clamped like any other, by raising `text` or `muted`); `heat` (exactly 5 colors for intensity 0 to 4; default: `line`, then `line` mixed 40/60/80/100% toward `accent`, so every level is clearly distinct from the one below); `states` (`locked`, `available`, `in_progress`, `done`; default `muted`, `accent`, `warn`, `success`); `font.display` (default `font.ui`); `radius.lg` (default `radius.md` + 4, at most 32); `glass` (`blur` 0 to 40 px, default 24; `saturate` 100 to 250 %, default 160; `tint` 0.3 to 0.95 surface opacity, default 0.55; `edge` 0 to 1 lit-rim strength, default 0.35; `shadow` 0 to 1, default 0.35; the group being present turns glass on); `backdrop` = `{ "gradient": { "stops": [2 to 4 colors], "angle": 0 to 360 } }` painted behind everything while glass is on (glass needs something to blur; with glass off the window stays the flat `bg`, so text never sits on the raw gradient). CSS variables: `--color-surface2`, `--color-surface3`, `--heat-0` to `--heat-4`, `--state-locked`, `--state-available`, `--state-in-progress`, `--state-done`, `--font-display`, `--radius-lg`, and, when glass is on, `--glass-bg`, `--glass-blur`, `--glass-saturate`, `--glass-edge`, `--glass-shadow` plus `data-glass="on"` on the root, and `--backdrop`. The key `ext` stays refused until mods have their own theme schema (M13). **Theme folders and art (ADR 0016).** A theme may be a folder, `themes/<name>/theme.json` plus `themes/<name>/assets/`; the folder wins over `themes/<name>.json`, and a theme can be copied to another machine as that one folder. The optional `art` group (no version bump) has the slots `portrait` (shown on Home), `card` and `background`, each `{ "file": "<name in assets/>", "alt": "<required text>", "scrim": 0 to 1 }`; unknown slots and keys are errors. Files are PNG, JPEG or WebP only, decided by magic bytes, which must also match the extension (`.png`, `.jpg`/`.jpeg`, `.webp`); an SVG, GIF or a PNG named `.jpg` is refused. Caps: 2 MB per file, 16 files per assets folder, 4096 px per side. File names are plain names (`[A-Za-z0-9][A-Za-z0-9_.-]{0,63}`, no `..`, no Windows device names), never paths. The host reads one asset through one read-only command confined to `themes/<name>/assets/` (no `..`, absolute paths, symlinks or junctions; a missing file is simply absent, anything else broken is refused). Text over art always sits on a scrim in the `surface` color: its opacity is the theme's `scrim` raised, if needed, to the minimum that keeps `text` at 4.5:1 (checked at 4.7:1) over the worst case of the image (full white or full black); a warning names the slot when it was raised. A missing, refused or undecodable image leaves its slot empty and reports an issue; the rest of the theme applies. The UI turns the bytes into a `blob:` URL (the CSP `img-src` allows `'self' data: blob:` and nothing else), shows them with the shared `ArtSlot` view (alt text required, `object-fit: cover`, scrim overlay, no animation), and revokes the URL on change or unmount. Animated or vector images and remote URLs are out of scope.

**`layouts/<name>.json`**: `name`, `rail` (screen ids, in order), `dock` (widget ids, in order), `root` (a pane tree up to 6 levels deep): `{ "type": "view", "id": ... }`, `{ "type": "tabs", "views": [...], "active"?: ... }`, or `{ "type": "split", "direction": "row" | "column", "children": [2 or more nodes], "sizes"?: [one percentage per child, adding up to 100] }`. Ids must be ones the app knows (views, rail items, dock widgets are listed in `apps/desktop/src/shell/registry.ts`); an unknown or duplicated id is an error. Dividers are draggable and keyboard-operable; double-click resets a divider. Pane sizes are not saved across restarts yet (roadmap M13.2).

**Contrast clamp.** Text and UI colors are checked against `bg` and `surface` (text and muted at least 4.5:1; accent, focus, success, warn, danger at least 3:1). A failing color is shown adjusted (moved toward white or black just far enough) and a warning names the token; the user's file is never rewritten. Backgrounds are never changed. With glass on, the check also runs on the effective surface (the `glass.tint` blend of `surface` over every `backdrop` color, worst case): if text or muted text could fall below 4.5:1 (the check uses 4.7:1, a margin for the blur and saturation that the plain color mix does not model), the tint is raised just far enough, in whole percents, and a warning names `glass.tint`; that warning is shown only while glass is not switched off. If a palette contradicts itself (for example light text that must be readable on both a dark `bg` and a light `surface2` the theme gave itself), the warning says it cannot be fixed.

**Last good wins.** Each reload reads settings, the chosen theme and the chosen layout. A missing file, invalid JSON, a schema error, or an unknown id keeps the previous good version of that part, reports a plain-language issue (shown as a toast, naming the file), and clears itself when the file is fixed. If the user's file is broken at startup, the shipped default is used. `settings.json` can be changed from the app (command bar); the app merges into what the user wrote and refuses to touch a settings file that is not valid JSON.

**Defaults.** The shipped files (`settings.json`, `default-dark`, `default-light`, layouts `study` and `focus`) live in `apps/desktop/src/userspace/defaults/` and are copied to the config folder on first run; existing files are never overwritten. The folder theme `studio-dark` (with a small generated `portrait.png`) ships the same way: the host installs the whole folder at once, only if the user has no theme of that name, after checking each image against the asset rules (a refused default leaves nothing behind). The command bar has "Theme: studio (portrait)".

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
- **Permissions** are declared in `mod.json`, checked per call, and shown to the user on first enable. No permission exists for writing events, changing XP, files outside mod storage, network, or running processes.
- **Versioning.** `api_version` is checked at load; incompatible mods are disabled with a message, never half-loaded.
- **No build step.** Mods are plain ES modules and CSS so an agent can write them directly.

## Reload pipeline

File change (host watcher) -> validate (schema, permissions, `api_version`, asset existence) -> stage -> swap in one frame -> on success take a snapshot to `history/`. On any failure: keep the last good version, show a toast with the error, and write it to the application log (and, from roadmap M5.6, the debug panel). A mod that crashes three times in 60 seconds is disabled until the user re-enables it.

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
