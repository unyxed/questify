# questify

A personal, offline desktop learning game: a sleek workstation where interactive courses come alive with real tests, XP and levels, a streak heatmap, a roadmap map, a skill tree, in-app video, an embedded editor, a pixel pet, and hints that cost XP. Built with Tauri; it sits beside your editor.

Status: early build (milestone M0, scaffold and quality gates). The docs are the product spec; the code is built milestone by milestone with Claude Code.

Build it yourself (prerequisites: Node 22+, pnpm 12, Rust stable, and your OS build tools; everything else is project-local):

```
pnpm check:env      # checks the prerequisites and says how to fix gaps
pnpm install
pnpm tauri dev
```

Start here:
- `docs/vision.md` - what and why
- `docs/spec/design-language.md` - how it should look and feel
- `docs/architecture.md` - how it is organized
- `docs/roadmap.md` - what to build, in order
- `AGENTS.md` / `CLAUDE.md` - instructions for coding agents

First step: open this folder in Claude Code and run `/milestone M0`.
