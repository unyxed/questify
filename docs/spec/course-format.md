# Course format (format_version 1)

A course is a folder in a library root: `courses/<course-id>/`.

```
hello-lists/
  course.toml
  lessons/
    01-grow/ ...            (see lesson-format.md)
  assets/                   optional: images or small data files referenced by lessons
```

## course.toml

```toml
format_version = 1
id = "hello-lists"                  # slug, unique in the library
title = "Hello, lists"
version = "0.1.0"                   # semver of the course content
language = "python"
summary = "A tiny example course used as a fixture and format reference."

[requires]                          # toolchain checks shown before starting
tools = [
  { name = "python", check = ["python", "--version"], min_version = "3.12" },
]
gpu = false                         # checked on the lesson's execution target

[run]
target = "host"                     # default execution target: host | linux (ADR 0013); lessons may override

[[sources]]                         # where the teaching comes from
id = "python-docs"
title = "The Python Tutorial"
kind = "docs"                       # book | docs | video | course | notes | other
location = "https://docs.python.org/3/tutorial/datastructures.html"
license = "PSF (verify before sharing)"   # SPDX id, a short text, or "unknown"
provenance = "human"                # how the SOURCE was made; usually human
retrieved_on = "2026-11-12"

[[chapters]]
id = "basics"
title = "List basics"
lessons = ["01-grow"]               # lesson folder names, in order

[prerequisites]
courses = []                        # course ids that should be done first (advisory)
```

## Rules

| Rule | Condition |
|---|---|
| C001 | `course.toml` valid, `format_version` supported, `id` slug matches folder name |
| C002 | every lesson listed in a chapter exists; no orphan lesson folders |
| C003 | source ids unique; every source has `title`, `location`, `license`, `provenance` |
| C004 | `license = "unknown"` is allowed but produces a warning and forbids embedding long excerpts |
| C005 | each lesson folder validates (L-rules) |
| C006 | `requires.tools` entries have a `check` command that is an argument list |
| C007 | course `version` is semver |
| C008 | `run.target`, if present, is `host` or `linux`; courses never name a distro |
| K001 | `skills.toml`, if present, is valid (shape in `spec/skill-tree.md`) |

## Format version note

Version 1 includes the optional `[run] target` default (ADR 0013). Version 1 has no loader yet (roadmap M1.1), so adding it needs no migration.

## Loading

`CourseLibrary` (`packages/core/src/app/course-library.ts`) loads `course.toml` (required), `skills.toml` (optional) and every folder under `lessons/` in folder-name order. A lesson folder is read as `lesson.toml`, `README.md`, the file lists of `starter/`, `solution/`, `tests/`, `tests_hidden/`, the names under `broken/`, and `traceability.toml` (parsed). Problems are reported with the file path inside the course (`lessons/01-grow/lesson.toml`), the field (`hints.0.tier`) and a plain message. A broken `course.toml` stops loading that course (`CourseLoadError`); a broken lesson or `skills.toml` does not. The cross-file rules (C and L tables) are the validator's job (`pnpm questify validate PATH`, roadmap M1.3; status in `lesson-format.md`).

## Content versioning

Changing a lesson's tests after the learner completed it does not revoke completion. Completion events reference `course_id`, `lesson_id`, and `course_version`.

## Identity

`(course_id, lesson_id)` is the stable key used by events and roadmaps. Renaming either is a breaking change; provide an `aliases` table if ever needed (not in v1).

## Provenance summary

`questify course info <id>` prints: sources with licenses, and counts of lessons by `teaching` and `practice` provenance, so the owner can see how much is AI-written.
