# 0004 - Event log as the source of truth for progress

Status: accepted
Date: 2026-11-12

## Context
XP, levels, streaks, heatmap, roadmap state, review scheduling, and achievements all derive from the same history. Rules (hint prices, XP curve, streak freezes) will change over time.

## Decision
Store an append-only log of domain events in SQLite (`events` table: id, timestamp UTC, type, payload JSON, schema version). All progress views are pure projections computed from events (cached, rebuildable). Rules live in `domain/` as pure functions.

## Consequences
- Change a rule, replay, get new results; export/import is trivial; new features (achievements, review) read the same history.
- Events must be treated as permanent: add fields, never reinterpret. Event schema changes get versioning.
- A little more code than updating counters, far less fragile.

## Alternatives considered
- Mutable counters and tables: simple, but history is lost and rule changes cannot be applied retroactively.
