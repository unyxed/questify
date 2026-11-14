# 0016 - Theme folders and image art slots

Status: accepted
Date: 2026-11-14
Amends: 0015 point 4, `spec/customization.md` (theme file, CSP)

## Context
ADR 0015 left images and shareable themes for later. A portrait, card art and a background make the workstation feel personal, and a whole look should be copyable to another machine as one folder. Images widen the CSP and need a host file command, and a theme is user-editable (and agent-editable) input, so the command must be hostile-input safe. Text over art must stay readable (AA).

## Decision
1. **Theme folder.** A theme may be `themes/<name>/theme.json` plus `themes/<name>/assets/`. The flat `themes/<name>.json` keeps working. If both exist, the folder wins.
2. **Slots.** An optional `art` group in theme format 2 (no `format_version` bump: optional, defaulted): slots `portrait`, `card`, `background`. Each slot is `{ "file": "<name in assets/>", "alt": "<required text>", "scrim": 0 to 1 }`. Unknown slots and keys are errors.
3. **Files.** PNG, JPG, WebP only, decided by magic bytes, and the extension must match the content family (a PNG named `.jpg` is refused). The Rust host is the authority for these rules; the TypeScript copy (`domain/theme-assets.ts`) exists for the in-memory fake and early validation, and both are held together by one hostile-case list. Caps: 2 MB per file, 16 files per theme folder, 4096 px per side. File names are plain names (`[A-Za-z0-9][A-Za-z0-9_.-]{0,63}` with an allowed extension), never paths; Windows device names are refused.
4. **Host command.** One read-only command returns the bytes of one asset of one theme, confined to `themes/<name>/assets/`. It refuses `..`, absolute paths, symlinks and junctions (the checked path is the one read), devices, oversized, wrong-type and too-many-files cases. No write path, no URLs, no remote content.
5. **Delivery.** The UI turns the bytes into a `blob:` URL. The CSP `img-src` gains `blob:` and nothing else.
6. **Scrim.** Text over art always sits on a scrim. A pure `domain` function gives the minimum scrim opacity that keeps `text` at 4.5:1 (checked at 4.7:1, as for glass) over the worst case of the image (full white or full black, whichever is worse for the theme). The theme's `scrim` can only raise it. A warning names the slot when it was raised.
7. **Failure.** A missing, refused or undecodable asset shows nothing in its slot and reports a plain-language issue; the rest of the theme applies ("last good" rules of 0015).
8. **`ArtSlot` view.** One shared view renders every slot, requires alt text, and applies the scrim.

## Consequences
- Themes can be shared as one folder. Nothing in user space gains a path to the filesystem beyond that one confined read.
- The CSP grows by `blob:` for images only.
- Slightly more host code with its own hostile-input suite, shared with the in-memory fake through one contract list.
- Worst-case scrim can look heavy on mid-tone art; the theme may not lower it. Accepted: readability wins.
- Animated or vector images, remote URLs and skins are out of scope (later ADRs).

## Alternatives considered
- **Data URIs inside theme.json:** no host command or CSP change, but bloats the file, defeats sharing and review, and size caps are awkward.
- **Absolute or relative paths anywhere on disk:** breaks copying to another machine and widens the read surface.
- **Any image type incl. SVG:** SVG can carry scripts and external references; raster only.
- **Per-pixel contrast measurement of the actual image:** more accurate but costly and needs decoding in `core`; the worst-case scrim is simpler and deterministic.
