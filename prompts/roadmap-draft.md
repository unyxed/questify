# Task: draft a roadmap from a goal

A roadmap is a DAG of goals the learner wants to reach. It is a plan; the app overlays progress on it. Format: `docs/spec/roadmap-format.md`.

## Inputs

- The learner's goal in a sentence or two, current level, weekly time budget, and any deadline
- `library.json`: courses already available (ids, titles, lesson counts, estimated hours, skills)
- `skills-registry.json`

## Output

`roadmap.toml` (`format_version = 1`) plus `roadmap.notes.md`.

## Procedure

1. **Decompose the goal** into the abilities needed, ordered by dependency. Ask what must be true before each step can be learned.
2. **Map to what exists.** For each step, prefer an existing course or lesson (`kind = "course"` or `"lesson"`, `ref` set). If nothing fits, create a `skill` or `milestone` node with no `ref` and list it under "missing material" in the notes so the owner can add sources.
3. **Keep it lean.** Typically 8-25 nodes. Use the minimal prerequisites: if A requires B and B requires C, do not also list A requires C (transitive reduction).
4. **Shape.** Aim for a graph that reads left to right with a few parallel tracks, converging on the goal. Group related nodes with a `lane` (for example `foundations`, `gpu`, `projects`) and give milestones concrete, checkable outcomes.
5. **Estimate effort** per node (`hours`) from course data where possible; otherwise a rough number you mark as an estimate. The notes give the total and a pace given the weekly budget.
6. **Validate.** Acyclic, ids unique, every `requires` exists. Fix errors; do not hand in an invalid file.

## Rules

- Do not invent courses. Missing material is reported, not fabricated.
- Do not pad. A short honest roadmap beats a long generic one.
- Provenance: record in a header comment that this roadmap is AI-drafted and unapproved. The app asks the owner to approve before saving.
