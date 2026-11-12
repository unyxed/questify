# 0008 - Dynamic XP and a skill tree from the event log

Status: accepted
Date: 2026-11-12

## Context
Fixed XP per lesson kind ignores effort and difficulty. The owner wants XP set by the agent per task and difficulty, and a visual tech tree of skills that updates itself.

## Decision
Each lesson carries `difficulty` (1-5), `estimated_minutes`, `xp`, and an `xp_rationale`. The agent proposes XP within bands defined by a rubric; the validator rejects values outside the band and requires the rationale. Skills are declared per course with per-lesson `share`; skill XP and tiers are projections of the event log (ADR 0004). The tree is a global merged graph with unlock rules.

## Consequences
- XP reflects effort; bands prevent inflation by a careless agent.
- Skill progress is always recomputable and migrates with the log.
- Course authors (agents) must tag skills; a registry avoids duplicates.
- Re-rating a lesson changes future XP only; past events keep their awarded XP.

## Alternatives considered
- Free-form agent XP: easy to inflate, hard to compare.
- Fixed XP per kind: simple, but dull and unfair.
- Storing skill state: drifts from the log.
