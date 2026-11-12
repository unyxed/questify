# Task: write tests for practice the source already provides

The source includes exercises (problem statements, maybe starter code or sample tests). Use them as they are. Your job is to make them runnable and verifiable without changing what they ask. Formats: `docs/spec/lesson-format.md`, `docs/spec/test-quality.md`.

## Inputs

- The provided exercise text and any provided code or tests, as files in the working folder
- Source id, location, and license from `course.toml`

## Output

A lesson folder per the lesson spec, where the README preserves the original exercise (verbatim only if the license allows copying; otherwise a faithful restatement plus a pointer), and `traceability.toml`, `behaviors.md`, `assumptions.md`.

## Procedure

1. **Parse the exercise into requirements.** Number every requirement the text states or clearly implies, each with a short pointer to where it comes from. Keep a separate list of things the text leaves **ambiguous** or underspecified.
2. **Provided tests first.** If the source ships tests, use them verbatim as the visible tests (keep attribution and license). Map each to a requirement. Do not "improve" them.
3. **Fill the gaps, only the gaps.** For each requirement with no test, write a test. For ambiguity, choose the most conservative reading, write down the assumption in `assumptions.md`, and do **not** write tests that depend on an assumption unless the exercise's own examples support it; flag it instead.
4. **Never add requirements.** If you think the exercise should demand more (extra edge cases, performance, input validation), you may not test for it. Put the suggestion in `assumptions.md` under `suggested_extensions`.
5. **Hidden tests.** Add hidden tests only as other instances of stated requirements (different inputs, boundaries) to defeat hardcoding. Each maps to a requirement id.
6. **Starter.** Use the provided skeleton if there is one. Otherwise create the minimal signatures implied by the exercise text.
7. **Reference solution and broken variants** as in `prompts/practice-and-tests.md` steps 6, 8. The solution must satisfy the original exercise as written.
8. **Difficulty and XP**: assess from the exercise itself using the rubric. **Skills**: tag per `prompts/skills-extraction.md`.
9. **Self-check** with `questify validate --check <lesson>` and fix failures in your tests or solution, never by loosening checks.

## Rules

- Fidelity over cleverness: the learner is doing the author's exercise, so tests must agree with the author's intent and examples.
- If the exercise's own examples contradict its text, stop and report under `open_questions`; do not pick a side silently.
- Same test-quality rules as `practice-and-tests.md`: one behavior per test, deterministic, public interface only, descriptive names, no slop.
