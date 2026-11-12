# 0003 - Courses, lessons, roadmaps as versioned plain files

Status: accepted
Date: 2026-11-12

## Context
Content must outlive any one implementation, be editable in an editor, diffable in git, and producible by agents.

## Decision
TOML for metadata, Markdown for human text, source files for code, JUnit XML for results. Every format carries an integer `format_version`; loaders migrate older versions in memory and refuse newer ones. Schemas are pydantic models; the specs in `docs/spec/` are the human-readable contract.

## Consequences
- Courses and roadmaps are portable and reviewable; agents can generate them with a clear target.
- Need migration code and fixtures when formats change.
- Validation (`questify validate`) is a first-class command.

## Alternatives considered
- Database-only content: opaque, hard to diff or author.
- YAML/JSON metadata: TOML is stdlib-readable (`tomllib`), comment-friendly, less ambiguous.
