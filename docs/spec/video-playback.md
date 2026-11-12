# Video playback (in-app)

Status: spec. Decision record: ADR 0010. Videos play inside the app window at full quality.

## Principle

The webview plays video natively with an HTML5 `<video>` element. The risk is codec support, which differs per OS webview, so the app guarantees playable files at import time instead of hoping.

## Import pipeline (host)

1. `ffprobe` the file: container, video/audio codecs, duration, embedded chapters.
2. If it is already **H.264 + AAC in MP4** (or WebM VP9/Opus where the platform supports it), reference it in place.
3. Otherwise transcode to H.264/AAC MP4 with ffmpeg (hardware encoder if available, `-preset veryfast`), written to the course's `media/` cache. Show progress; keep the original untouched.
4. Extract a poster frame and a thumbnail strip for the chapter timeline.
5. Sources are local files or URLs the owner already has rights to play. The app does **not** download videos (AGENTS.md).

Fallback: if the webview still cannot play a file, "Open in mpv" launches mpv in its own window synced by IPC (chapter bounds respected). mpv is optional.

## Player

- Bounded chapter playback: start at chapter `start`, pause at `end`, replay, previous/next unlocked chapter. Seeking outside the chapter is allowed but marks the chapter as "skimmed" (no effect on XP).
- Controls: play/pause, +/-10 s, speed (0.75 to 2x), captions (from `transcript.jsonl` rendered as WebVTT), volume, fullscreen, picture-in-picture.
- Chapter timeline: segments sized by duration; state per chapter: locked, available, watched, practiced (lit). Click to jump to unlocked chapters.
- Keyboard: `Space` pause, `J` `L` seek, `[` `]` chapter, `R` replay, `P` go to practice.
- Events: `ChapterWatched(course, lesson, from, to)` when playback reaches the chapter end. Watching never grants XP; practice does.

## Quest flow

`watch chapter N` (bounded) -> `practice N` (editor, tests) -> XP and skill gain -> `chapter N+1` unlocks. A chapter with no practice may be self-attested for at most 5 XP.

## Chaptering

Unchanged: `video-chaptering.md`, `tools/video_prep.py`, `prompts/video-chaptering.md`.

## Platform notes (to verify in the spike, roadmap M0.2)

- Windows (WebView2, Chromium-based): H.264/AAC expected to play.
- macOS (WKWebView): H.264/AAC expected to play.
- Linux (WebKitGTK): depends on installed GStreamer plugins; the doctor check tells the user what to install. Treat as the risky platform.
- WSL: run the app on the Windows host.

## Doctor

`Settings > Health` checks ffmpeg/ffprobe, a test clip decode in the webview, optional mpv, and shows OS-specific fixes.

## Testing

- Unit: chapter state machine, caption conversion, bounds logic.
- Integration: host import pipeline on small fixture clips (already H.264, needs transcode, audio-only, corrupt).
- Manual matrix: one real clip on each OS, recorded under "Verified platforms" below.

## Verified platforms

| Platform | Webview | H.264/AAC | Date |
|---|---|---|---|
| Windows 11 | WebView2 | ? | |
| macOS | WKWebView | ? | |
| Linux | WebKitGTK | ? | |
