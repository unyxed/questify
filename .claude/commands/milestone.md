---
description: Plan and start a roadmap milestone (example /milestone M1)
argument-hint: <milestone id, e.g. M1>
---

Start milestone **$ARGUMENTS**.

1. Read `docs/roadmap.md` and find the milestone. If it does not exist, stop and say so.
2. Read only the specs and ADRs that milestone links to, plus `docs/architecture.md`.
3. Check which steps are already ticked. Work on the first unticked step only.
4. Reply with a short plan: files to create or change, tests to write first, and how "Done when" will be proven. Do not write code yet.
5. Wait for approval. After approval: tests first for domain logic, then implementation, then run `/verify`, then ask `spec-guardian` to review the diff, then tick the step in the roadmap.
