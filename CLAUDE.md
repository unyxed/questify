@AGENTS.md

# Claude Code specifics

## Working style

- Start every milestone in plan mode: read the roadmap step and its specs, then propose a short plan and wait for approval. `/milestone <id>` does this.
- Keep changes small and verifiable. After each unit of work run `/verify`.
- When a spec is unclear, ask one precise question instead of guessing.
- Use subagents to keep the main context clean:
  - `spec-guardian`: after finishing a step, ask it to review the diff against specs and the architecture rules.
  - `lesson-auditor`: after creating or changing any lesson or course, ask it to audit quality and provenance.
  - `blind-solver` and `red-team-solver`: quality gates G4/G5 for generated lessons; run each in a fresh context (`docs/spec/test-quality.md`).
- The `video-chaptering` skill (`.claude/skills/video-chaptering/`) turns a long video into chapter quests using `tools/video_prep.py`.
- The `course-author` skill (`.claude/skills/course-author/`) is the procedure for turning a source into a course. The in-app course maker follows the same procedure (`docs/spec/course-maker.md`).

## Slash commands in this repo

| Command | Use |
|---|---|
| `/milestone <id>` | plan and start a roadmap milestone (example: `/milestone M1`) |
| `/verify` | run lint, format check, types, import contracts, tests; summarize failures |
| `/new-adr <title>` | create the next numbered ADR from the template |
| `/idea <text>` | park an idea in `docs/ideas.md` without building it |

## Context hygiene

- Prefer reading the one relevant spec over loading all of `docs/`.
- Do not paste large course content or logs into the conversation; write them to files and read what you need.
- If the conversation gets long, summarize state into the current roadmap step's notes before clearing.

## Platform notes

Windows 11 is the primary development platform; it must also work on macOS and Linux (lessons can run in WSL as the `linux` target, ADR 0013). Video support per platform is tracked in `docs/spec/video-playback.md`. Use `pnpm` and `cargo`, not global installs. Do not assume bash utilities exist at runtime (they may in your sandbox); the app itself must not call `bash`, `sh`, `sed`, `grep`, etc. on the host (the one exception: inside the Linux target the distro's login shell, argument-safe form only, ADR 0013 point 6).
