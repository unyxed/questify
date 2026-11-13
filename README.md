# questify

A personal, offline desktop learning game: a sleek workstation where interactive courses come alive with real tests, XP and levels, a streak heatmap, a roadmap map, a skill tree, in-app video, an embedded editor, a pixel pet, and hints that cost XP. Built with Tauri; it sits beside your editor.

Status: early development. Course loading and validation, the test runner, the quest screen with an embedded editor, progress (XP, levels, streak) and Home work today. The heatmap, map, skill tree, video, pet and the course maker are planned (see `docs/roadmap.md`).

Build it yourself (prerequisites: Node 22+, pnpm 12, Rust stable, and your OS build tools; everything else is project-local):

```
pnpm check:env      # checks the prerequisites and says how to fix gaps
pnpm install
pnpm tauri dev
```

Checks: `pnpm lint && pnpm typecheck && pnpm deps && pnpm test` (plus `cargo test` and `cargo clippy` in `src-tauri`, and `pnpm perf` for the performance budgets).

Start here:
- `docs/vision.md` - what and why
- `docs/spec/design-language.md` - how it should look and feel
- `docs/architecture.md` - how it is organized
- `docs/roadmap.md` - what to build, in order
- `AGENTS.md` - instructions for coding agents
