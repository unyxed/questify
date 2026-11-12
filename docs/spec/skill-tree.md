# Skill tree

Status: spec. Decision record: ADR 0008.

## What it is

A global, visual, gamified tech tree of the abilities the learner has gained. It is built automatically from completed work and grows across courses. It is distinct from the roadmap: the roadmap is a plan of goals; the tree is a record and map of skills.

## Data

Per course, `skills.toml`:

```toml
format_version = 1

[[skills]]
id = "systems.memory.pointer-aliasing"
title = "Reason about pointer aliasing"
domain = "systems"
parents = ["systems.memory.pointers"]
description = "Predict the effect of writes through aliased pointers."
target_xp = 120
```

Per lesson, in `lesson.toml`:

```toml
[[skills]]
id = "systems.memory.pointer-aliasing"
share = 0.6
```

Shares per lesson sum to at most 1.0. The global graph is the union of all courses' skills (same id = same node; conflicting titles are resolved by first-seen and reported by `questify doctor`).

## Progress

`skill_xp = sum(lesson_xp_earned * share)` projected from the event log (ADR 0004). Nothing is stored except events; the tree is always recomputable.

Tiers sit at 20%, 45%, 70%, 100% of `target_xp`: Novice, Apprentice, Adept, Master. A node's tier changes emit `SkillTierReached` events (for animation and the activity feed).

## Unlock rules

- A node is **locked** until at least one parent is Novice or higher (root nodes start unlocked).
- Locked nodes are visible (dim) so the learner sees what lies ahead.
- XP can accrue to a locked node only if a lesson declares it, which validation warns about (a lesson should require its skill's parents).

## Freshness (optional, off by default)

If enabled, a skill not exercised for N days shows "rusty" visually. It never lowers XP or tier. Review lessons restore the glow.

## Screen

Canvas-rendered graph, domains as branches, nodes as tiered glyphs with radial progress. Interactions: pan, zoom, focus, search, select a node for details (lessons that advance it, XP, next lesson), jump to "next best quest" for a skill. Animations: tier-up burst, edge light-up, unlock reveal, idle shimmer on the frontier. See motion.md. Reduced motion shows static states.

## Authoring rules

Skills are abilities, not topics. 1-3 per lesson, 8-30 per course, reuse registry ids. Enforced by `prompts/skills-extraction.md` and validation: unknown parent, cycle, share overflow, duplicate id with different domain.
