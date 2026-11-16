# Lesson format (format_version 1)

A lesson is a folder inside a course: `courses/<course-id>/lessons/<NN-slug>/`.

```
01-grow/
  lesson.toml        metadata, run config, hints, steps, provenance
  README.md          instructions the learner reads in the app
  starter/           files copied to the learner workspace on first open
  tests/             visible tests (run on `run` and `submit`)
  tests_hidden/      hidden tests (run on `submit` only); optional
  solution/          reference solution, same file names as starter/ (never shown unless revealed)
  broken/<name>/     wrong-but-plausible solutions; each folder overlays starter/ and MUST fail the tests
```

`code`, `chapter`, and `project` lessons need all of the above except `tests_hidden/` (strongly recommended whenever hardcoding could satisfy visible tests) plus `traceability.toml` (see test-quality.md). `quiz` lessons need only `lesson.toml` and `README.md`. There are no standalone `read` or `watch` lessons: reading and watching are *steps* inside a lesson, followed by practice, so every lesson ends in something the learner does.

## lesson.toml

```toml
format_version = 1
id = "grow"                         # unique in the course; slug
title = "Return a new list"
kind = "code"                       # code | chapter | quiz | project
concept = "Copying vs mutating a list"   # the ONE idea this lesson teaches
difficulty = 2                      # 1-5, rubric below
estimated_minutes = 10              # realistic time to complete, including reading/watching
xp = 40                             # base XP for a passing submit; must sit in the band for difficulty x minutes
xp_rationale = "One new idea, small function, two edge cases."   # required; one line

[provenance]
teaching = "ai-written"             # how the explanation was produced: human | ai-assisted | ai-written
practice = "ai-written"             # how exercise + tests were produced

[[sources]]                         # pointers into course.toml [[sources]]
ref = "python-docs"                 # id of a course source
location = "Tutorial 5.1 'More on Lists'"

[run]                               # code and project kinds
preset = "python-pytest"            # runner preset (sets language + command); may be omitted if `command` is given
language = "python"
command = ["python", "-m", "pytest", "-q", "--junitxml={results}"]   # {results} is replaced by the output path
timeout_seconds = 20
target = "host"                     # optional: host | linux; overrides the course default (ADR 0013)
edit = ["grow.py"]                  # files the learner edits (shown in the file list)

[[hints]]                           # authored hints, optional; see spec/hints.md
tier = 1
text = "What happens to the original list if you call append on it?"

[[hints]]
tier = 2
text = "Look for a way to make a copy before changing anything: slicing or list()."

[[skills]]                          # skill tree; see skill-tree.md
id = "python.lists.copying"
share = 0.7

[[steps]]                           # optional ordered teaching steps shown before the practice
type = "video"                      # video | url | file | text
location = "video.mp4"              # path or URL; videos play in the app (video-playback.md)
start = 200.0                       # seconds; chapter lessons take these from chapters.toml
end = 540.0
note = "Watch the segment on list copying."
```

Step types: `video` (needs `location`; optional `start` and `end` together, `end > start`), `url` and `file` (need `location`), `text` (inline reading: the text is `note`, no `location`). `note` is optional on the other types.

Optional `quality.json` is written by the pipeline (test-quality.md), not by hand.

## Difficulty and XP rubric

Agents propose `difficulty` and `xp`; the validator enforces the band.

| difficulty | meaning | XP band (per 10 min of `estimated_minutes`) |
|---|---|---|
| 1 | restates basics, one step | 8-15 |
| 2 | one new idea, direct application | 15-25 |
| 3 | new idea plus combining earlier ones, edge cases | 25-40 |
| 4 | multi-step reasoning, subtle pitfalls, unfamiliar tooling | 40-60 |
| 5 | integrates several concepts, design choices | 60-90 |

Allowed `xp` = band_low..band_high x (estimated_minutes / 10), each end rounded (halves up, after any halving or 1.5x) and never below 1; quiz and teach-back steps use half the band; `project` may use up to 1.5x the top of the band (the bottom is unchanged). In code: `code` and `chapter` use the plain band, the `quiz` kind uses half, `project` the 1.5x top; teach-back (M12) will get its own kind. A chapter with no practice (self-attested, at most 5 XP, `progression.md`) cannot occur yet because L003 requires practice files for chapters. `xp_rationale` must be non-empty and name the factors (idea count, edge cases, tooling, integration). Re-rating a lesson affects only future awards (ADR 0008).

## Kind behavior

| Kind | Learner does | Completion |
|---|---|---|
| `code` | edits files, `run`, `submit` | passing `submit` (visible + hidden tests) |
| `project` | like `code`, larger; **hints disabled** | passing `submit` |
| `chapter` | watches the bounded video segment in the app, then practices | passing `submit` |
| `quiz` | answers questions (later milestone) | all correct |

## README.md

Short instructions in the author's own words: the goal, the exact behavior the tests check (every tested behavior must be stated), constraints, an example. A pointer to the source section is shown from `[[sources]]`. At most a brief excerpt of third-party text, per ADR 0005.

## Workspace

On first open the app copies `starter/` to `~/questify/workspace/<course>/<lesson>/` on the lesson's resolved target (for `linux` on Windows, that path is inside the WSL distro's home). The workspace is keyed by `(course, lesson, target)`; changing a lesson's target creates a new workspace after confirmation. The app never overwrites existing workspace files. `reset` (with confirmation) re-copies the starter and records an event. Progress never depends on the target.

## Test layout rules

- Visible tests assert the behavior stated in README.md. They may be read by the learner.
- Hidden tests exist to defeat hardcoding and to cover edge cases implied by the README; they appear in results only as `hidden test N` with a pass/fail and a generic message.
- Tests must be deterministic, offline, and independent of execution order.
- Tests import the learner's files by the names in `edit`; they must not depend on the learner's directory beyond that.

## Self-check requirements (enforced by `questify validate --check`)

1. Starter fails at least one visible test.
2. Solution passes all visible and hidden tests.
3. Every `broken/<name>` fails at least one test.
4. Two consecutive runs of the solution give identical results.
5. All tested behavior is mentioned in README.md (checked by the auditor/agent, not mechanically).

Findings (implemented in M2.3, `packages/core/src/app/self-check.ts`; each is an error and names the lesson, and for variants the folder):

| Rule | Condition |
|---|---|
| S001 | the starter passes every visible test (requirement 1) |
| S002 | the solution fails a visible or hidden test (requirement 2; hidden tests are reported as `hidden test N`) |
| S003 | a `broken/<name>` variant passes every test (requirement 3) |
| S004 | two solution runs differ in any per-test outcome (requirement 4) |
| S005 | a run gave no usable answer: timeout, crash, tests that error instead of failing, an unreadable file, a preset that is not available yet (set `run.command`), hidden test files whose tests were never reported, or a `broken/<name>` that changes nothing compared with the starter |

The starter runs with the visible tests only; the solution (starter with `solution/` on top) and each broken variant (starter with `broken/<name>/` on top) run with visible and hidden tests. Visible tests are placed under `tests/`, hidden ones under `tests_hidden/`, in the temp folder. A crash or timeout never counts as "a test failed", so a broken environment cannot make a bad lesson look good. Hidden tests are reported only as `hidden test N`, and crash output that mentions a hidden test or its file is dropped from the messages. If no lesson was checked (all skipped), the command prints "nothing was checked" and exits 1. Lessons without `[run]`, on the `linux` target (the CLI checks run on the host; the app runs those in WSL), or that did not load are skipped, with the reason printed. The structural rules run first and `--check` runs no code when they fail.

## Validation rules (structural; each needs a failing-fixture test)

| Rule | Condition |
|---|---|
| L001 | `lesson.toml` present, valid TOML, `format_version` supported |
| L002 | `id` is a slug, unique within the course |
| L003 | `kind` known; required files for the kind exist |
| L004 | `difficulty` 1-5; `xp` positive integer within the rubric band; `xp_rationale` non-empty (naming the factors is checked by the M10.3 lints) |
| L005 | `provenance.teaching` and `provenance.practice` present and valid |
| L006 | every `[[sources]].ref` exists in `course.toml` |
| L007 | `run.command` or `run.preset` present for `code`/`project` |
| L008 | every file in `run.edit` exists in `starter/` and `solution/` |
| L009 | hint tiers are 1..3, unique, ordered; tier 1-2 text contains no code block of more than 3 lines |
| L010 | `project` lessons define no hints |
| L011 | step `location` and `start/end` are well formed; `chapter` lessons have a video step with `start < end` |
| L012 | `[[skills]]` ids exist in `skills.toml` or registry; shares sum <= 1.0 |
| L013 | `traceability.toml` covers every test and every README behavior (code/chapter/project) |
| L014 | `run.target`, if present, is `host` or `linux`, and only on kinds that have `[run]` (`code`, `project`); `quiz` and `chapter` lessons without `[run]` must not set it |

## traceability.toml (format_version 1)

Written next to `lesson.toml` for code, chapter and project lessons (rules in `test-quality.md`). Shape, checked by `packages/core/src/formats/traceability.ts`:

```toml
format_version = 1

[[behaviors]]
id = "B1"                                   # unique in the file
text = "Returns a new list with x appended."  # a behavior the README states
source = "python-docs: 5.1 More on Lists"   # pointer into a course source
tests = ["test_returns_list", "test_other_values"]   # at least one test name
```

Unknown keys are rejected. The validator requires at least one behavior (L013); that every test and every README behavior is covered comes with roadmap M10.3.

## Validator status (roadmap M1.3)

`pnpm questify validate PATH` (PATH: a course folder, a lesson folder, or a folder of courses) runs these rules through `validateCourse` (`packages/core/src/app/validate-course.ts`). Exit codes: 0 ok, 1 problems found, 2 usage or file error. Each rule has a failing-fixture test (`validate-course.test.ts`).

| Rule | Status |
|---|---|
| L001-L012, L014 | fully enforced. L003 means: `README.md` for every kind; `starter/`, `solution/`, `tests/` (not empty) and `traceability.toml` for code, chapter and project lessons. |
| L004 | difficulty 1-5, positive XP, a non-empty rationale and the **XP band** (difficulty x minutes, `domain/xp-rubric.ts`) are enforced. Deferred to the M10.3 lints: checking that `xp_rationale` actually names the factors (idea count, edge cases, tooling, integration); today it only has to be non-empty. |
| L013 | the file must parse (`behaviors` with `id`, `text`, `source`, at least one `tests` entry, unique ids) and list at least one behavior; **matching the names against the real tests and the README** comes with roadmap M10.3 (it needs per-language test parsing). |
| C001-C004, C006-C008 | fully enforced. C005 ("each lesson validates") has no finding of its own: a course is valid when none of its lessons has an error. |
| K001 (new) | `skills.toml` exists-and-valid. Unknown skill ids in a lesson are L012; the skill graph (cycles, unknown parents) comes with roadmap M9.1. |

Notes: with no `skills.toml`, any skill a lesson names is an L012 error (the global registry that could also satisfy L012 arrives with roadmap M9.1). Under `pnpm questify`, pnpm reports every failure as exit code 1; call `pnpm --filter @questify/cli exec tsx src/index.ts validate PATH` to see the exact 0/1/2. `--check` (M2.3) runs the self-check after the structural rules and exits 1 when either finds a problem. In a folder of courses only subfolders with a `course.toml` are validated.

Open spec question: L007 asks for `run` on code and project lessons only, and L014 says chapter lessons have no `[run]`, but a chapter lesson ends in a passing submit (see "Kind behavior"), which needs something to run. The validator follows the text literally (a chapter lesson may or may not have `[run]`). To decide before the first chapter lesson is built (roadmap M8).

## Schema versus validator

The zod schemas (`packages/core/src/formats/{lesson,course,skills,chapters}.ts`, M1.1) enforce the shape of **one file**: required fields, types, enums, ranges, id formats, and rules that look only inside that file (hint tier 1 to 3, `start < end` in one step, skill share above 0 and at most 1). Unknown keys are rejected. The validator (M1.3, see "Validator status" above for what is deferred) enforces everything that looks **across files or at the disk**: unique ids, `ref` and skill ids that exist, files that exist, hint text rules, per-skill share sums, and the L and C rule IDs above. The XP band (difficulty x minutes) needs the rubric table, so it is a rule in the validator (`domain/xp-rubric.ts`, M3.3). Defaults the schema fills in: `sources`, `hints`, `skills` and `steps` default to empty, and `run.timeout_seconds` to 20.

Some L and C rules are already caught by the schema because they are about one file's shape (L002 and C007 id and version format, L004 difficulty and positive XP, L005 provenance values, L009 tier range, C003 required source fields, C006 `check` as an argument list). The validator reports those under their rule IDs by wrapping the schema errors, so M1.3's failing-fixture tests exercise them through the same parsers.

Limits the schema enforces beyond the field lists above (so a typo cannot create an absurd value): `title` up to 120 characters, `concept` up to 200, `estimated_minutes` up to 600, `run.timeout_seconds` 1 to 120 (test-runner.md), ids and slugs up to 64 characters, skill ids up to 120. `run.edit` must list at least one file whenever `[run]` exists. `retrieved_on` is a quoted date such as `"2026-11-12"`.

## Migration

Bump `format_version` on breaking changes; add `migrate_lesson_vN_to_vN+1` and a fixture of the old version.

Version note: version 1 includes the optional `run.target` field (ADR 0013). Version 1 has no shipped files or loader yet (roadmap M1.1), so adding it needs no migration.
