# Agent prompts

Plain-Markdown task prompts that work with **any** coding agent (Claude Code, Codex, opencode, a local model with file tools). They assume only that the agent can read files, write files, and run the listed commands. The app's course maker uses these same files, so behavior is identical whether a human or the app starts the job.

How to use one by hand: open an agent in the repo, give it the prompt file as the instruction ("Follow prompts/video-chaptering.md"), and point it at the input files named in the prompt's **Inputs** section.

| Prompt | Job | Output |
|---|---|---|
| [video-chaptering.md](video-chaptering.md) | split a long video into chapter quests | `chapters.toml` |
| [practice-and-tests.md](practice-and-tests.md) | design practice and tests when none is provided | lesson folder |
| [tests-for-provided-practice.md](tests-for-provided-practice.md) | write tests for exercises the source already provides | tests + behavior list |
| [blind-solver.md](blind-solver.md) | quality gate: solve a lesson from the instructions only | `blind-solve-report.json` |
| [red-team.md](red-team.md) | quality gate: try to pass tests without solving | `red-team-report.json` |
| [skills-extraction.md](skills-extraction.md) | tag lessons with skills for the skill tree | `skills.toml` + lesson tags |
| [roadmap-draft.md](roadmap-draft.md) | draft a roadmap from a goal | `roadmap.toml` |

Conventions shared by all prompts:
- Output formats are defined in `docs/spec/`; the prompts name the spec to follow.
- Mechanical checks are done by tools (`tools/video_prep.py`, `questify validate`), not by judgment. Run them and fix what they report.
- Never invent content that is not in the source. If something is missing or ambiguous, write it under `open_questions` and continue conservatively.
- Never copy long passages of third-party text (see `docs/adr/0005-source-pointers-provenance.md`).
- Gate prompts (blind-solver, red-team) must run in a **fresh context** with only the files they are allowed to see.
