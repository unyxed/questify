# Roadmap format and view (format_version 1)

A roadmap is a directed acyclic graph of goals the owner wants to reach, drawn on the Map canvas with progress overlaid.

## File: `~/questify/roadmaps/<id>.toml`

```toml
format_version = 1
id = "gpu-engineer"
title = "GPU engineer"
goal = "Write and profile fast GPU kernels"

[[nodes]]
id = "cpp-basics"
title = "C++ basics"
kind = "course"                     # course | lesson | skill | milestone
ref = "cpp-basics"                  # course id, or "course-id/lesson-id" for kind=lesson; omitted for skill/milestone
requires = []
lane = "foundations"                # optional
hours = 20                          # optional estimate

[[nodes]]
id = "memory"
title = "Memory model"
kind = "course"
ref = "cpp-memory"
requires = ["cpp-basics"]

[[nodes]]
id = "cuda-basics"
title = "CUDA basics"
kind = "course"
ref = "cuda-basics"
requires = ["memory"]

[[nodes]]
id = "first-kernel-project"
title = "Ship a kernel"
kind = "milestone"                  # manual: marked done by the owner
requires = ["cuda-basics"]
```

## Rules

| Rule | Condition |
|---|---|
| R001 | valid TOML, supported `format_version`, `id` slug |
| R002 | node ids unique; every `requires` id exists |
| R003 | graph is acyclic (report the cycle path) |
| R004 | `course`/`lesson` nodes have `ref`; refs need not exist in the library (shown as "missing course") |
| R005 | at most 200 nodes (render budget) |

## Node state (derived, never stored)

| State | Meaning |
|---|---|
| `locked` | at least one required node is not `done` |
| `available` | all requirements done, nothing started |
| `in_progress` | some progress (course: 1+ lessons completed; skill/milestone: marked "started") |
| `done` | course: all lessons completed; lesson: completed; skill/milestone: marked done |

Progress percentage for course nodes = completed lessons / total lessons. Skill and milestone nodes are marked by the owner with events `NodeMarked(node_id, state)`.

## Layout (deterministic)

1. Assign each node a layer = longest path length from any root (nodes with no `requires`).
2. Order nodes within a layer by the average position of their requirements (barycenter), repeated a few sweeps to reduce crossings; ties broken by `id`.
3. Columns = layers, left to right. Node box: fixed width (default 22), height 3 (title line, progress bar line, border).
4. Edges: horizontal/vertical box-drawing lines routed in the gutter between layers; merge shared segments; avoid crossing node boxes.
5. Output is a grid of cells (character + style); widgets scroll it. Layout is a pure function `layout(graph) -> Placement` in `domain/`, unit tested with golden fixtures.

## Base view behavior

- Colors by state; selected node highlighted; arrow keys move selection along edges (left = a requirement, right = a dependent, up/down = siblings); Enter opens the course or lesson; `m` marks a skill/milestone; `/` searches; `f` focuses the next available node.
- Minimap or "you are here" indicator when the graph is wider than the screen.

## AI-drafted roadmaps

The maker proposes a roadmap from a goal. Requirements: output must pass R-rules before it is shown; the UI shows the proposed graph and a node list for approval or editing; nothing is saved until approved. Provenance is recorded in a comment header.


## "Really good" roadmap view (v2 requirements)

The Map is a WebGL canvas (PixiJS) with a camera, not a DOM diagram. Requirements:

- **Lanes**: nodes carry an optional `lane` (for example `foundations`, `gpu`, `projects`); lanes are horizontal bands with a label and tinted background. Layout keeps lanes contiguous while minimizing crossings.
- **Groups**: optional `group` collapses several nodes into one expandable cluster node showing aggregate progress.
- **Critical path**: the longest remaining chain of undone nodes to the goal is highlighted; its length and estimated hours are shown ("~34 h left at your pace").
- **Estimates**: nodes may carry `hours`; otherwise derived from course lessons (`estimated_minutes`). The footer shows total remaining time and projected finish date from the recent pace.
- **Motion** (motion.md): a light pulse travels along the critical path edges; completing a node plays a pulse and unlocks dependents with a reveal; focus moves with an eased camera glide.
- **Navigation**: pan, zoom (3 levels: overview, normal, detail), minimap, `/` search with jump, `f` focus next available, `c` center on current, `g` go to goal, `z` fold group, `e` edit mode.
- **Edit mode**: add, rename, relink, delete nodes and edges from the app with live validation (R-rules) and undo/redo. Writes the file atomically.
- **Skill overlay**: toggle to show which skills (skill-tree.md) each node advances.
- **Drafts**: AI-drafted roadmaps (`prompts/roadmap-draft.md`) open as a diff against the current file; accept per node.
- **Accessibility**: `Tab` switches to a list view of the same graph; states use icons plus color.

New rules: R006 `lane` and `group` are slugs; R007 groups have no cycles and every member exists; R008 `hours` is positive.

Tests: golden layout fixtures including lanes and groups; critical-path property tests (equals longest path over undone nodes); visual tests for each zoom level; edit-mode undo/redo properties.
