# Task: design practice and tests for a lesson (no practice provided)

The source teaches a concept but gives no exercise. You design the practice and the tests. Learners will rely on these tests being correct and meaningful, so quality matters more than speed. Formats: `docs/spec/lesson-format.md`, `docs/spec/test-quality.md`.

## Inputs

- The chapter or section: a pointer (source id + location) and the teaching text or transcript segment, as files in the working folder
- `course.toml` (sources, language, toolchain), the outline entry for this lesson (concept, kind, difficulty guess)
- `skills-registry.json` if present (existing skill ids)

## Output

A complete lesson folder: `lesson.toml`, `README.md`, `starter/`, `tests/`, `tests_hidden/`, `solution/`, `broken/<name>/` (2-4), `traceability.toml`. Provenance: `teaching` per the source (`human` if the explanation comes from the human source), `practice = "ai-written"`.

## Procedure

1. **Extract the concept.** Write one sentence: the single idea this lesson teaches. If you cannot, the section is too broad; say so in `open_questions` and propose a split.
2. **List the behaviors.** Write 3-8 observable behaviors a correct solution must show, each stated precisely (inputs, outputs, errors, edge cases). Each behavior must be justified by the source or be a direct consequence of the concept. Do not add requirements the source gives no basis for.
3. **Choose the exercise style** that best fits the concept (implement, fix-the-bug, complete-the-code, predict-then-verify, extend-a-program, refactor-to-pass, write-a-test-for-given-code). Prefer styles where the learner must *use* the concept, not just type it back. Solvable in 5-15 minutes by someone who understood the teaching.
4. **Write README.md** in your own words: the goal, the exact behaviors (the list from step 2), constraints, one or two examples, and the source pointer. Every tested behavior must appear here. Nothing tested may be a surprise.
5. **Write the starter.** Minimal, runs or compiles, fails the visible tests. Include signatures and, where helpful, a few comments; never partial solutions beyond the style's needs.
6. **Write the reference solution.** Idiomatic, clear, minimal. It is what you would be happy to show a learner.
7. **Write tests** following `docs/spec/test-quality.md`:
   - one behavior per test; names state the behavior (`test_returns_new_list_without_mutating_input`)
   - arrange / act / assert, no logic in tests, no loops hiding multiple cases (use parametrization)
   - cover each listed behavior, including its boundary cases
   - deterministic: no time, network, randomness without a fixed seed, or order dependence
   - test through the public interface the README names; never assert on private details
   - **visible tests** = the stated behaviors; **hidden tests** = the same behaviors on other inputs, designed so hardcoding or special-casing fails
   - consider property-based or table-driven tests where the behavior is a rule over many inputs
8. **Write 2-4 `broken/` variants**: plausible mistakes a learner would make (off-by-one, mutating input, wrong type, ignoring an edge case, hardcoded output). At least one must pass all visible tests and fail only hidden tests.
9. **Write `traceability.toml`**: for each behavior: id, text, source pointer, test ids (visible and hidden). Every test maps to a behavior; every behavior has a test.
10. **Set difficulty and XP** using the rubric in `docs/spec/lesson-format.md` (difficulty, minutes, `xp`, one-line `xp_rationale`). `xp` must fall in the band for difficulty x minutes (for example difficulty 2 and 10 minutes allows 15-25; the validator rejects anything else with rule L004), so pick the difficulty and minutes honestly first and the XP from the band second.
11. **Tag skills** if a registry is present (`prompts/skills-extraction.md` rules): reuse existing ids; propose new ones only when none fit.
12. **Author hints**: tier 1 a guiding question, tier 2 names the concept/function and why, tier 3 outlines the approach. None contains the solution.
13. **Self-check** with `questify validate --check <lesson>`: starter fails, solution passes, every broken variant fails, results deterministic. Fix the lesson, never weaken the check.

## Rules

- No slop: no `assert True`, no tests that restate the implementation, no tests that pass for the wrong reason, no vague README.
- Do not copy third-party text beyond a short phrase.
- If the concept cannot be practiced in code, do not force it. Report it and propose a quiz or teach-back instead.
- Record every assumption under `open_questions` in `lesson.toml` comments or the notes file; do not hide them.
