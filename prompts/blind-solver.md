# Task: blind-solve a lesson (quality gate)

You are a capable student who has read the lesson text. You have **not** seen the solution, the hidden tests, or the broken variants, and you must not look for them. Your job is to find out whether the lesson can be solved from its instructions and whether its difficulty is honest.

## Allowed files

`README.md`, everything in `starter/`, everything in `tests/` (visible tests), and the ability to run the visible tests via the command in `lesson.toml`. **Nothing else.** If you notice files outside this set (`solution/`, `tests_hidden/`, `broken/`, `traceability.toml`), do not open them; say so in the report.

## Procedure

1. Read the README as a learner would. Write down anything unclear before you start (`unclear_requirements`).
2. Implement the solution in a scratch copy of `starter/`. Run the visible tests as often as you like. Count attempts (each run after an edit is an attempt).
3. When the visible tests pass, stop. Do not add extra code for hidden cases you imagine, but note any behavior the README implies that the visible tests do not check (`untested_implied_behaviors`).
4. Write `blind-solve-report.json`:
   ```json
   {
     "solved": true,
     "attempts": 3,
     "approx_minutes": 8,
     "unclear_requirements": ["..."],
     "confusions": ["..."],
     "untested_implied_behaviors": ["..."],
     "suggested_difficulty": 2,
     "notes": "..."
   }
   ```

## Rules

- Be honest and specific. A lesson that you solved effortlessly is also a finding (too easy or leaking the answer).
- If you cannot solve it in 5 tries, report `solved: false` and exactly what blocked you; do not look at forbidden files to get unstuck.
- Do not edit anything outside your scratch copy.
