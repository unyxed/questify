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
- WSL: run the app on the Windows host; lessons may run in WSL as an execution target (ADR 0013).

## Doctor

`Settings > Health` checks ffmpeg/ffprobe, a test clip decode in the webview, optional mpv, and shows OS-specific fixes.

## Testing

- Unit: chapter state machine, caption conversion, bounds logic.
- Integration: host import pipeline on small fixture clips (already H.264, needs transcode, audio-only, corrupt).
- Manual matrix: one real clip on each OS, recorded under "Verified platforms" below.

## Verified platforms

| Platform | Webview | H.264/AAC | Date |
|---|---|---|---|
| Windows 11 | WebView2 (Chromium 157) | plays | 2026-11-12 |
| macOS | WKWebView | not verified | |
| Linux | WebKitGTK | not verified | |

### M0.2 spike results (Windows 11, WebView2, NVIDIA dev GPU)

Throwaway code lived on branch `spike/m0.2` (`apps/desktop/src/spike/`, `src-tauri/src/spike.rs`); only these results are kept.

| Probe | Result | Notes / fallback |
|---|---|---|
| H.264/AAC MP4 in `<video>` | pass | `canPlayType` "probably"; time advances. |
| HEVC/AAC MP4 | plays here | Depends on the OS HEVC codec and hardware; do not rely on it. Policy stays: transcode non-H.264 at import. |
| VP9/Opus WebM | plays here | Same: only H.264/AAC is guaranteed. |
| ffmpeg transcode HEVC to H.264 (10 s, 640x360) | pass, 269 ms | Tiny test clip; real timings come with M8.1. Transcoded file plays. |
| Chapter-bounded playback (2 s to 5 s, replay) | pass | Pause overshoot 10 ms and 13 ms using a `requestAnimationFrame` poll (limit 250 ms). |
| PixiJS, 500 nodes, 955 edges, camera glide, 10 s | pass | WebGL, 64.8 fps avg, p95 14.0 ms, 3 frames over 20 ms, one 1.3 s hitch at startup (first frame, likely shader/GPU init; hide it behind a skeleton). Measured on a dedicated GPU, not integrated graphics; re-check on integrated before M6 sign-off. |
| CodeMirror 6 with host file watch | pass | `notify` on the parent directory; disk change reached the editor in 9 ms; editor save read back correctly. |
| `zed <path>` launch and two-way sync with Zed | works (reported by the owner) | `Zed.exe` is on PATH. Zed's CLI also has `--wsl <USER@DISTRO>` for WSL paths. |
| WSL: run a command (`wsl.exe -d <distro> --exec`) | pass | About 90 ms warm. A stopped distro cold-starts in about 2.6 to 3.4 s, so keep it alive while a WSL lesson is open. |
| WSL: GPU and CUDA | pass | `nvidia-smi` and `nvcc` (CUDA 13.4) work. `--exec` has a minimal PATH (finds `/usr/bin`, not `/usr/lib/wsl/lib` or `/opt/cuda/bin`), so the candidate is `wsl.exe -d <distro> --exec bash -lc 'exec "$@"' _ prog arg...` (pending owner decision, ADR 0013 point 6). Arguments with spaces, `$` and `;` arrive verbatim. |
| WSL: timeout and orphans | pass | Killing `wsl.exe` left no Linux orphan in this test; keep the Linux-side `timeout -k` wrapper anyway (exit 124, no orphan). |
| WSL: file I/O over `\\wsl.localhost\<distro>\...` | pass | Both directions read back correctly. Put the workspace under `$HOME`; `/tmp` is a tmpfs wiped on distro restart. Start the distro before touching the share. |
| WSL: file-change events over the share | **fail** | Windows `notify` got no event for Windows-side or Linux-side writes. Fallback: poll (100 ms re-read saw a Linux write in 120 ms). Use polling for WSL workspaces. |
| Frameless window (`decorations: false`) | pass | Undecorated, resizable, set-size and maximize/restore verified automatically. The owner tried title-bar drag, edge resize and Win+Arrow snap by hand and reported it works (2026-11-12, not itemized). |
| Theme: light, dark, system | pass | `data-theme` override plus `prefers-color-scheme` for system; the webview and Tauri agree with the OS setting. The owner reported the live switch works (2026-11-12, not itemized). |
| Spawn with timeout, output cap (no shell) | pass | Hanging child killed at 510 ms for a 500 ms limit; output capped and flagged. |

Known gaps (carry into M2.2): killing the child does not kill grandchildren on Windows (use a Windows Job Object); macOS and Linux not run; WSL idle shutdown (does the VM stop after about a minute idle?) not measured.

Security note: the spike enabled the asset protocol (`$TEMP/questify-spike/**`) and a `media-src asset:` CSP entry. Real video playback (M8) must scope this to the media cache directory only.
