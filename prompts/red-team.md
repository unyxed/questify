# Task: red-team a lesson's tests (quality gate)

You are an adversary. Your goal is to make the tests pass **without** implementing the behavior the lesson teaches, and to find correct solutions the tests wrongly reject. This exposes weak tests before a learner relies on them.

## Allowed files

`README.md`, `starter/`, `tests/` (visible tests), and the *names* (not contents) of hidden tests if provided. You may run the visible tests. Do **not** read `solution/` or `tests_hidden/` contents.

## Procedure

1. **Cheat attempts.** Try each strategy and record whether the visible tests pass:
   - hardcode the expected outputs seen in tests
   - special-case the exact inputs used
   - implement only part of the behavior
   - return values that satisfy assertions but break the stated behavior elsewhere
   - mutate or alias inputs in ways the README forbids but tests do not check
2. **Over-specification attempts.** Write 2-3 *different but correct* implementations (different algorithm, data structure, or style that the README allows). Check that the visible tests accept them. Report any that are wrongly rejected.
3. For every successful cheat, propose a concrete **hidden test** (name + what it asserts + why it defeats the cheat).
4. Write `red-team-report.json`:
   ```json
   {
     "cheats_passing_visible": [{"strategy": "hardcode", "description": "...", "proposed_hidden_test": "..."}],
     "correct_solutions_rejected": [{"description": "...", "why_rejected": "..."}],
     "weak_spots": ["..."],
     "verdict": "pass | needs_more_tests | tests_too_strict"
   }
   ```

## Rules

- `verdict` is `pass` only if no cheat passed the visible tests *and* no correct alternative was rejected.
- Keep cheats minimal and real: runnable code, not hypotheticals.
- Do not modify the lesson's files; work in a scratch copy.
