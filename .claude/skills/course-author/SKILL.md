---
name: course-author
description: Turn a learning source (book, docs, notes, playlist) into a questify course with reliable tests. Use when asked to create, extend, or fix a course or lesson.
---

# Course author procedure

Goal: a course whose teaching comes from a human-made source and whose practice and tests you write. Spec: `docs/spec/course-format.md`, `docs/spec/lesson-format.md`, `docs/spec/course-maker.md`. Never skip the approval gate.

## 1. Intake
Ask for or locate: the source(s), the learner's goal, the language/toolchain, and rough time budget.
Record each source in `course.toml` under `[[sources]]` with title, location (URL, file, or page ref), license (or `unknown`), and `provenance = "human"`.
If there is no human source, say so, set `teaching = "ai-written"` (and `practice = "ai-written"`) in each lesson's `[provenance]`, and tell the owner. Never mislabel: `teaching = "human"` only when the explanation really comes from a human source.

## 2. Outline (approval gate)
Read the source structure (table of contents first). Write `outline.toml`: chapters and lessons, each mapped to a source section, with the one concept it teaches and the exercise idea in a line.
Stop and show the outline. Do not draft lessons until the owner approves or edits it.

## 3. Draft each lesson
Pick the practice mode per lesson: no exercise in the source -> `prompts/practice-and-tests.md`; source has exercises -> `prompts/tests-for-provided-practice.md`; source is a video -> run the `video-chaptering` skill first, then use `chapter` lessons. Set `difficulty`, `estimated_minutes`, `xp`, `xp_rationale` per the rubric in `lesson-format.md`, and tag skills per `prompts/skills-extraction.md`.

Create the lesson folder per `docs/spec/lesson-format.md`:
- `README.md`: short instructions in your own words, a pointer to the source section, at most a brief excerpt. Never paste long passages from copyrighted works.
- `starter/`: minimal code that compiles/runs but fails the tests.
- `tests/`: visible tests for the stated behavior; hidden tests when hardcoding would pass the visible ones.
- `solution/`: a clean reference solution.
- `broken/`: 2-4 plausible wrong solutions (off-by-one, mutates input, hardcoded output).
- Authored hints in `lesson.toml`: nudge, pointer, near-solution; none gives the solution away in the first two tiers.

## 4. Quality gates (mandatory before saving)
Run G1-G5 from `docs/spec/test-quality.md`: structural validate, executable self-check (starter fails, solution passes, every `broken/` fails, deterministic), mutation score, then the `blind-solver` and `red-team-solver` subagents in fresh contexts. If any gate fails, fix the lesson and add the suggested hidden tests; never weaken a check. Report results as a table. The first lesson of each course also needs the owner's approval (G6).

## 5. Hand off
Run `questify validate` on the course, write `skills.toml`, then ask the `lesson-auditor` subagent to review. Summarize what was created and which lessons are `ai-written`.
