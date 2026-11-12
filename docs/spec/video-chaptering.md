# Video chaptering ("quest-ifying" long videos)

Status: spec. Decision record: ADR 0009. Implemented by `tools/video_prep.py` (mechanical) and `prompts/video-chaptering.md` (judgment).

## Goal

A long video becomes a series of short chapters, each one a quest: watch a bounded segment, then practice one concept. Any agent can do this, with the same result quality, because the mechanical work is done by a tool and the judgment work is constrained by a prompt and checked by a validator.

(The word "watermark" in the original request is implemented as chapter markers: boundaries placed in the video's timeline. Visible overlays on frames are not part of this feature.)

## Pipeline

1. `video_prep.py probe <video>`: duration, streams, embedded chapters -> `probe.json`
2. Transcript: `transcript-import` from existing captions (srt/vtt), or `transcribe` (faster-whisper, optional) -> `transcript.jsonl`
3. `video_prep.py candidates <video>`: silences + scene changes -> `candidates.json`
4. Agent runs `prompts/video-chaptering.md` and writes `chapters.toml`
5. `video_prep.py snap`: moves boundaries to the nearest natural break within tolerance
6. `video_prep.py validate-chapters`: must pass with zero errors
7. `video_prep.py export`: ffmetadata / OGM for players that load chapters
8. The course maker turns each chapter into a lesson (`kind = "chapter"`) and runs `practice-and-tests.md` (or `tests-for-provided-practice.md` if the source supplies exercises)

## Chapters file

The app reads this file with the zod schema in `packages/core/src/formats/chapters.ts` (M1.1). It checks one file's shape only (types, `difficulty` 1 to 5, `end > start`, slug ids) and is more lenient than the tool: `summary` and `key_terms` default to empty if missing. The tool's validator rules below (V001 to V019) stay the stricter gate for authoring.

```toml
format_version = 1
video = "video.mp4"
duration = 3600.0

[[chapters]]
id = "ch01"
title = "Why pointers exist"
start = 0.0
end = 312.4
concept = "A pointer is an address that lets code refer to data without copying it."
summary = "..."
key_terms = ["pointer", "address", "dereference"]
difficulty = 2
estimated_practice_minutes = 12
quest = "Implement swap(a, b) using pointers."
```

## Validator rules (V001-V019)

format_version; required fields; unique id and title; length min 120 s, max 720 s, target 240-480 s (warning outside target); difficulty 1-5; first start about 0 and last end about duration; gaps and overlaps beyond 1.5 s; boundaries near a silence, scene change, or sentence end; at least half of `key_terms` literally present in the chapter's transcript. Exit codes: 0 ok, 1 errors, 2 usage/IO.

## What the tool cannot judge

Whether a chapter teaches exactly one concept, whether a quest is worthwhile, and whether the speaker depends on visuals. That is the agent's job, with `chapters.notes.md` flagging visual dependencies and open questions for the owner. The pilot-lesson review (docs/spec/test-quality.md) catches the rest.

## Quest mapping

Each chapter becomes a lesson with: `source` pointer (video id + `start-end`), `kind = "chapter"`, `difficulty` from the chapter, XP from the rubric (docs/spec/progression.md), skills from `skills-extraction.md`. Chapters of one video form a chain with `requires` edges so quests unlock in order.
