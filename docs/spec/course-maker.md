# Course maker

Turns human-made sources into a playable course: the teaching comes from the source; agents write the practice and tests (or use the source's own practice and write only the tests). Every lesson feels the same regardless of source. Work is split into deterministic tools, agent-agnostic prompts in `prompts/`, and validators/gates (ADR 0009). Same procedure as `.claude/skills/course-author/SKILL.md`; this spec is what the in-app maker (and any CLI form of it) must implement.

## Principles

- Human source first. Without a source the maker still works but labels everything `ai-written` and warns.
- Pointers, not copies (ADR 0005). Short excerpts only, and only within license limits.
- Human approval before drafting, and a mechanical self-check before saving.
- Resumable and cheap: each stage writes artifacts; nothing is redone unless asked.

## Practice modes (per lesson, decided at outline time)

| Mode | When | Prompt | Provenance |
|---|---|---|---|
| `generated` | source teaches but gives no exercise (tutorial, article, lecture) | `prompts/practice-and-tests.md` | practice `ai-written` |
| `provided` | source supplies exercises | `prompts/tests-for-provided-practice.md` | practice `human`, tests `ai-written` (or `human` if shipped) |
| `none-possible` | concept cannot be practiced in code | quiz or teach-back, reduced XP band | labelled |

## Video sources

A video (or a course that is mainly one long video) goes through `video-chaptering.md` first: probe, transcript, candidates, agent chaptering, snap, validate. Each chapter becomes a `chapter` lesson (watch a bounded segment in the terminal, then practice). The owner supplies or points to the video; questify never downloads it.

## Stages

1. **Intake.** Inputs: one or more sources (folder of Markdown/text, PDF path, URL list, playlist list with owner's notes), learner goal, language/toolchain, time budget. Each source gets `title`, `location`, `license` (ask; default `unknown`), `provenance`, `retrieved_on`. The maker reads only what the owner provides or points to; it does not crawl sites.
2. **Outline.** The agent reads the source's structure and proposes `outline.toml`: chapters and lessons, each with `concept`, `source_ref` (section/page/timestamp), `kind`, exercise idea, estimated minutes, prerequisites.
3. **Approval gate.** The owner reviews, edits, reorders, deletes. Nothing is drafted before approval. Approval is recorded.
4. **Draft lessons** one at a time using the prompt for the lesson's practice mode, producing the folder in `lesson-format.md`: README (own words), starter, visible tests, hidden tests, solution, 2-4 `broken/` variants, `traceability.toml`, authored hints (tiers 1-3), provenance labels, **difficulty, estimated minutes, XP with rationale** (rubric in lesson-format.md), and skill tags (`prompts/skills-extraction.md`).
5. **Quality gates** (mandatory): G1-G5 from `test-quality.md` (structural, executable self-check, mutation, blind solve, red team). G6 human pilot review applies to the first lesson of every course. Failing lessons are not saved to the library; they remain in `.maker/drafts/` with the failure report. The agent may retry up to N times (default 3) with the failure report as context.
6. **Audit.** Run `questify validate` on the course, build `skills.toml`, and check the skill graph (cycles, unknown parents). The lesson-auditor agent checks "instructions state every tested behavior" and "one concept per lesson".
7. **Save.** Write into the library, record `CourseCreated`. Print a provenance summary: lessons by teaching/practice labels and sources with licenses.

## outline.toml (v1)

```toml
format_version = 1
course_id = "hello-lists"
goal = "Understand list copying vs mutation"
[[sources]]
id = "python-docs"
[[lessons]]
id = "01-grow"
chapter = "basics"
concept = "Copying vs mutating a list"
source_ref = { source = "python-docs", location = "5.1 More on Lists" }
kind = "code"
exercise = "Implement grow(s, x) returning a new list with x appended"
estimated_minutes = 10
```

## Quality bar for a lesson

The gates in `test-quality.md` are the enforcement; this list is the intent.

- One concept; the exercise is solvable in about 5-15 minutes by someone who read the pointer.
- Instructions state every behavior the tests check; no hidden surprises except hidden tests that check the same stated behavior with different data.
- Tests fail for wrong reasons rarely: no timing, randomness, or environment dependence.
- Broken variants are plausible mistakes (off-by-one, mutation, hardcoded output, wrong type), not absurd code.
- Hints never contain the solution in tiers 1-2.

## Copyright and licensing rules

- Never copy long passages of third-party text. Excerpt limit: one short passage per section, under 25 words, unless the license explicitly allows copying (then record the license and copy as allowed).
- `license = "unknown"` forbids excerpts beyond a short phrase and warns on validate.
- Never scrape or automate paid platforms. If the owner has a source file they are entitled to use, they provide it.
- Label provenance honestly. Mislabeling is a bug.

## Roadmaps

The maker can also draft a roadmap from a goal and the owner's library (`roadmap-format.md`); same approval and validation rules.

## Interfaces

- App service `CourseMaker` with methods per stage, emitting progress events for the UI.
- CLI: `questify course new --source PATH [...]`, `questify course check PATH`.
- Prompts live in the repo's `prompts/` folder (shared with humans and any agent) as versioned Markdown files, each with the expected output schema (pydantic) and tests using `FakeProvider` recordings.

## Failure handling

Provider errors pause the run with a resumable state. Schema-invalid output is retried once with the validation error, then reported. Cost control: a per-run call cap and a visible counter.
