# 0015 - Theme format v2 and the liquid glass option

Status: accepted
Date: 2026-11-13
Amends: 0012 (themes layer), `spec/design-language.md` ("depth from layer color, not shadows"), `spec/customization.md` (theme file)

## Context
A theme today is 10 colors, 2 fonts and 2 radii (format 1). `spec/design-language.md` already promises tokens that the format cannot express: three surface steps, a heat ramp (heatmap, M4.1) and per-state node colors (map, M6). Home wants a display face for the level number. A "liquid glass" look is wanted as an option (translucent, blurred, softly lit surfaces over a colorful backdrop). Art in the interface (portrait, card art, backgrounds) and handing a whole look to someone else may follow.

The risk is a theme system with no end. Rules: a token enters the format only if something in the next few milestones uses it; the format stays strict (typos are errors); the core look must not change for anyone who does nothing.

## Decision
1. **Format version 2 is additive.** `themes/*.json` gains optional groups; every one has a derived default, so a file without them looks exactly as before. The loader accepts versions 1 and 2 and migrates version 1 in memory. The owner's files are never rewritten (shipped defaults are copied once and never overwritten, so existing themes stay version 1 for good). A newer version is refused with a clear message. Unknown keys remain errors, which also keeps the key `ext` unusable until mods get their own theme schema (M13).
2. **Tokens added, each with its consumer:**

   | Token | Consumer | Default when absent |
   |---|---|---|
   | `colors.surface2`, `colors.surface3` | panes, cards, dock (design-language: 3 surface steps) | `surface` mixed up to 6% and 12% toward `text`, reduced as far as needed to keep text and muted text at AA (so a derived step never warns) |
   | `heat` (5 colors, level 0 to 4) | heatmap, M4.1 | level 0 = `line`; levels 1 to 4 = `line` mixed 40/60/80/100% toward `accent` (amended: mixing from `surface` left level 1 almost equal to level 0 on dark palettes) |
   | `states` (`locked`, `available`, `in_progress`, `done`) | map nodes, M6 (and course status) | `muted`, `accent`, `warn`, `success` |
   | `font.display` | Home level and XP numbers, headings | `font.ui` |
   | `radius.lg` | cards, dialogs | `radius.md` + 4 (at most 32) |
   | `glass` (`blur`, `saturate`, `tint`, `edge`, `shadow`) | raised surfaces when glass is on | glass is off when the group is absent |
   | `backdrop.gradient` (2 to 4 colors, angle) | the window background behind glass; shown only while glass is on | none (flat `bg`) |

   Density, free-form CSS, arbitrary shadows, and fonts per component were considered and have no consumer yet: they stay in `ideas.md`.
3. **Liquid glass is an opt-in, token-driven exception to "no shadows".** Blur, a lit edge and a soft shadow exist only through the `glass` group and only on raised surfaces (title bar, rail, dock, command bar, cards, toasts). Rules:
   - Shipped themes stay flat; one extra shipped glass theme demonstrates the look.
   - `settings.json` gets `glass: "auto" | "off"` (default `auto`): `off` always shows flat solid surfaces. `auto` follows the theme and also turns glass off when the OS asks for reduced transparency.
   - Contrast is enforced on the **effective** surface: the tint blended over the backdrop colors (each gradient stop, worst case). If text or muted text would fall below AA, the tint is raised just far enough and a warning names `glass.tint` (the file is unchanged), like the color clamp.
   - Backdrop blur is the expensive token on integrated graphics (vision: 60 fps). It is measured, not assumed: the glass theme must be checked by eye in the running app before it is recommended, and a frame-time check joins the performance budgets. The adaptive degradation in `spec/motion.md` (frame-time monitor lowers effects) gets "turn glass off" as its first step.
4. **Images and theme folders are a separate decision (0016, roadmap M3.6).** They widen the CSP and add a host file command, so they are not bundled here. Direction: raster formats only (PNG, JPG, WebP), local files only, a theme may be a folder (`themes/<name>/theme.json` plus `assets/`) so a whole look can be shared.
5. **Event types stay open for other domains** (not a theme matter, recorded here because it is the same "keep it formable" principle): non-core event types must contain a dot (`<domain>.<Type>`); core learning events keep their current names. See `spec/event-log.md`.

## Consequences
- Existing themes and the shipped ones render identically; new vars are added, none changes value. A test pins this.
- The theme parser has two shapes and a migration; every later format change follows the same pattern (accept N-1, migrate in memory).
- More CSS variables and a few utility classes; components must use tokens only (a hardcoded value is a bug).
- Glass costs GPU time. The kill switch, the OS preference and the planned frame-time fallback are the mitigations; an unmeasured glass theme is not a default.
- Platform webviews differ (WebView2, WKWebView, WebKitGTK): `backdrop-filter` needs a prefix on some, and every glass rule needs a solid fallback.

## Alternatives considered
- Free-form CSS in themes: maximal freedom, but no validation, no contrast guarantee, hostile to the strict CSP we want (M14.5 drops `unsafe-inline`), and agents would produce fragile themes.
- A separate "skin" format for glass: duplicates the token system. Tokens in one theme file keep one pipeline and one contrast checker.
- Wait until M13: the heatmap (M4.1) and map (M6) need these tokens now; adding them later means retrofitting literals.
