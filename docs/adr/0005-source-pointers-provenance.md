# 0005 - Sources by pointer, with provenance labels

Status: accepted
Date: 2026-11-12

## Context
Teaching material should be human-made rather than AI-authored, and other authors' rights, including paid platforms' content, must be respected.

## Decision
A course records its sources in `course.toml` (title, location, license, provenance). Lessons point to source sections and include at most short excerpts; full text is embedded only when the license allows it. Every lesson and source carries a provenance label: `human`, `ai-assisted`, or `ai-written`. The app never scrapes third-party sites; the user supplies sources.

## Consequences
- Courses can be shared without redistributing others' text; the user always knows what is AI-written.
- Validation rejects missing license/provenance.
- Some courses will require the user to have the source locally or accessible.

## Alternatives considered
- Copy source text into lessons: simpler offline reading, but rights and ethics problems.
- Fully AI-written courses: fast, but conflicts with the goal of human-made teaching.
