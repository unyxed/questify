---
name: video-chaptering
description: Turn a long video into validated chapter quests for a questify course. Use when a course source is a video or playlist.
---

# Video chaptering

Specs: `docs/spec/video-chaptering.md`, `docs/spec/video-playback.md`. Prompt: `prompts/video-chaptering.md`. Tool: `tools/video_prep.py`.

1. `python tools/video_prep.py probe VIDEO > probe.json`
2. Transcript: `transcript-import CAPTIONS.srt` if captions exist, otherwise `transcribe VIDEO` (needs faster-whisper). If neither is possible, stop and ask the owner for captions.
3. `python tools/video_prep.py candidates VIDEO > candidates.json`
4. Follow `prompts/video-chaptering.md` to write `chapters.toml`.
5. `snap`, then `validate-chapters`; repeat until zero errors.
6. `export` for players. Report `chapters.notes.md`.
7. Hand the chapters to the course-author skill; each chapter becomes a `chapter` lesson.

Never download videos. Work from files or URLs the owner provides.
