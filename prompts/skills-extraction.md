# Task: tag lessons with skills for the skill tree

Skills are the reusable abilities a learner gains. They accumulate across courses and drive the tech tree. Format: `docs/spec/skill-tree.md`.

## Inputs

- All lessons of the course (`lesson.toml` concept + README), `course.toml`
- `skills-registry.json`: existing skills in the learner's library (ids, titles, parents). May be empty.

## Output

- `skills.toml` in the course root (skills this course teaches or advances)
- In each `lesson.toml`: `[[skills]]` entries with `id` and `share` (0-1, shares sum to at most 1.0 per lesson)

## Procedure

1. **Reuse before inventing.** For each lesson, look for an existing registry skill that matches the ability. Match by meaning, not wording. Reuse the id exactly.
2. **Define new skills sparingly.** A skill is an ability ("can reason about pointer aliasing"), not a topic ("pointers") and not a single lesson. Aim for 1-3 skills per lesson, and 8-30 skills per course. Ids are namespaced, lowercase, dot-separated: `domain.area.skill` (for example `systems.memory.pointer-aliasing`).
3. **Place each skill in the graph.** Give `domain` (a top-level branch like `systems`, `gpu`, `web`), `parents` (skills that should be understood first; keep it a DAG; prefer existing registry skills), and a short `description`.
4. **Size each skill.** `target_xp` = total XP of the lessons that advance it, scaled so a typical learner reaches the top tier only after completing most of them. Tiers sit at 20%, 45%, 70%, 100% of `target_xp`.
5. **Split lesson XP across skills** using `share` according to how much of the lesson each skill exercises. Do not give every lesson an even split by default.
6. Run `questify validate` and fix reported problems (unknown parent, cycle, share overflow, id collisions).

## Rules

- No vanity skills ("completed course X"). A skill must be demonstrable by code the learner wrote.
- Do not create a new skill when an existing one fits within the same ability.
- If two registry skills overlap, do not merge them yourself; list them under `open_questions` for the owner.
