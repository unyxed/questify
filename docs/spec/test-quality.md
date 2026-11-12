# Test and practice quality ("no slop")

Status: spec. Applies to generated practice and tests, and to tests written for provided practice.

## Two modes

- **Generated practice**: source gives no exercises. Agent follows `prompts/practice-and-tests.md`. `provenance.practice = "ai-written"`.
- **Provided practice**: source gives exercises. Exercises are used as-is; the agent only writes tests and the harness, following `prompts/tests-for-provided-practice.md`. `provenance.practice = "human"`, `tests = "ai-written"` unless the source ships tests.

Both pass the same gates, so every lesson feels the same.

## Lesson artifacts

`README.md`, `starter/`, `tests/` (visible), `tests_hidden/`, `solution/`, `broken/<name>/` (2-4 plausible wrong solutions), `traceability.toml` (behavior -> source pointer -> test ids), optional `assumptions.md`.

## Authoring rules

One behavior per test. Descriptive names. Arrange/act/assert, no logic in tests. Deterministic (no time, network, unseeded randomness, order dependence). Public interface only. Hidden tests are other instances of the same behaviors. Every behavior in the README is tested; every test maps to a behavior; nothing tested is absent from the README. No `assert True`, no assertions that restate the implementation.

## Gates (run in order; each must pass)

| Gate | Check | Who runs it | Pass condition |
|---|---|---|---|
| G1 structural | `questify validate`: schema, files present, traceability complete, no empty/trivial tests (AST lint) | tool | zero errors |
| G2 executable | starter fails visible tests; solution passes all; each broken variant fails at least one; results stable over 3 runs (M2.3 implements the two identical solution runs of `lesson-format.md`; the third run is deferred) | tool | all hold |
| G3 mutation | mutate the solution (operator flips, off-by-one, return constants, drop statements); tests must kill the mutants | tool (mutmut, cargo-mutants, Stryker, or a small built-in mutator per language preset) | mutation score >= 0.8 on solution code (preset may lower with justification) |
| G4 blind solve | fresh agent with README + starter + visible tests only solves it | prompt `blind-solver.md` | solved in <= 5 attempts, no blocking unclear requirement |
| G5 red team | fresh agent tries to cheat visible tests and to find correct solutions wrongly rejected | prompt `red-team.md` | verdict `pass` (else add suggested hidden tests and rerun) |
| G6 human pilot | owner reviews the first lesson of each course (and any lesson flagged by the gates) | person | approval recorded in `quality.json` |

Failing a gate returns the lesson to the author agent with the report. Three failed rounds mark the lesson `needs-human`.

## quality.json

Written per lesson by the pipeline: gate results, mutation score, blind-solve attempts, red-team verdict, reviewer, timestamp, tool versions. The UI shows a small badge (verified / pilot-approved / needs-human). Lessons without it are labeled unverified.

## Difficulty calibration

Blind-solve attempts and minutes feed back into `difficulty`: if the blind solver suggests a difference of two or more bands, the lesson is flagged for re-rating (rubric in lesson-format.md).

## Non-goals

No attempt to grade open-ended design quality automatically. Concepts that cannot be tested in code become a quiz or a teach-back step (reduced XP band) rather than a weak test.
