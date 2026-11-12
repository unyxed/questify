# Vision

## One sentence

A desktop game-workstation for learning to code and think in systems: courses with real tests, XP and levels, a streak heatmap, a roadmap map, a skill tree, in-app video, an embedded editor, a pixel pet, and hints that cost something, all in one sleek window that sits beside your editor.

## Why it exists

The owner learns best by doing, wants the pull of a game loop, and wants everything in one place without depending on an internet connection or a paid platform's interactive layer. Paid platforms are good; this is a private tool that makes the owner's own chosen material playable, and an engine they can grow.

## Principles

1. **The practice loop is the product.** Read, edit code in the editor, run tests, see results, gain XP. If this loop is not fast and satisfying, nothing else matters.
2. **Real tests or nothing.** A lesson that can be passed without understanding is a bug. Every lesson proves itself (starter fails, solution passes, wrong solutions fail).
3. **Human teaching, machine practice.** Explanations come from human-made sources. Agents write exercises, tests, and checkpoints around them, and everything is labeled by provenance.
4. **Kind game design.** Hints cost XP but never take you below your level; streaks have rest days; nothing guilt-trips. The goal is a healthy habit, not a compulsion loop.
5. **Offline-first, single-user, local.** No accounts, no cloud, no telemetry. The only network use is an AI provider the owner configures.
6. **Files are contracts.** Courses, lessons, roadmaps, and results are plain, versioned, human-readable files. Any part of the app can be rewritten without breaking them.
7. **AI is optional.** With no provider configured, the app still runs every lesson, shows authored hints, tracks progress, and renders everything.
8. **Dynamic rewards.** XP follows difficulty and effort, set by the course-making agent within validated bands; skills accumulate into a tech tree across courses.
9. **No slop.** Generated practice and tests pass mechanical and adversarial quality gates before the learner ever sees them (`docs/spec/test-quality.md`).
10. **Shape it by asking.** The look and many features live in user-space files (themes, layouts, skins, sandboxed mods) that any agent can change safely; the core mechanisms cannot be reached from there (ADR 0012).
11. **Built to grow.** Ideas are cheap; scope is expensive. New ideas are parked (`ideas.md`) and enter through the roadmap, with clear module boundaries so adding one does not rewrite another.

## Non-goals

- No website or web app: no server, no browser, no accounts. A native desktop window only (Tauri), with a game-workstation design, not a page-based web design.
- No scraping, mirroring, or automation against paid learning sites. Course content from third parties is referenced by pointer, not copied (see ADR 0005).
- No multiplayer, leaderboards, accounts, or sync (could be revisited later via an ADR).
- The embedded editor is for lesson files only; it does not try to be an IDE. Zed stays the place for real projects.
- No downloading or ripping of videos. Videos play inside the app from files or URLs the owner already has rights to (ADR 0010).

## Success criteria for v1

- Complete a lesson end to end in under a few seconds of tool overhead (open, edit, run, submit).
- Open the app daily and see XP, streak, heatmap, and the next lesson in one glance.
- Create a new course from a source, with an approval step, and have every generated lesson pass its own self-check.
- A long video becomes chapter quests and plays inside the app at full quality.
- Works on Windows, macOS, and Linux; lessons that need Linux (CUDA and similar) run in WSL from the same app, with identical progress.
- The map, tree, pet, and reward effects run at 60 fps on integrated graphics and feel like a game, not a website.
- The owner can add a new idea (a new lesson kind, a new provider) by adding a module, not by editing five.
