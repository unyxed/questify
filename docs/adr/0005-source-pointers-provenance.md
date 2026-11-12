# 0005 - Sources by pointer, with provenance labels

Status: accepted
Date: 2026-11-12

## Context
The owner wants human-made teaching material, not AI-authored lessons, and wants to stay on the right side of other authors' rights, including paid platforms' content.

## Decision
A course records its sources in `course.toml` (title, location, license, provenance). Lessons point to source sections and include at most short excerpts; full text is embedded only when the license allows it. Every lesson and source carries a provenance label: `human`, `ai-assisted`, or `ai-written`. The app never scrapes third-party sites; the owner supplies sources.

## Consequences
- Courses can be shared without redistributing others' text; the owner always knows what is AI-written.
- Validation rejects missing license/provenance.
- Some courses will require the owner to have the source locally or accessible.

## Alternatives considered
- Copy source text into lessons: simpler offline reading, but rights and ethics problems.
- Fully AI-written courses: fast, but conflicts with the owner's preference for human teaching.
