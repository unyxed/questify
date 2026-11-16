# 0013 - Execution targets: host and Linux (WSL)

Status: accepted
Date: 2026-11-12
Amends: 0010 (WSL consequence), 0011 (runner adapters)

## Context
Some lessons need Linux rather than the Windows host (Linux-only toolchains, systems or kernel work, GPU compute and similar; these are examples, not the design center). The user develops on Windows 11 with an Arch Linux WSL2 distro. Code editors handle this seamlessly. Progress, XP, streaks and the skill tree must be identical wherever a lesson runs.

The M0.2 spike measured the facts this decision rests on (`docs/spec/video-playback.md`, "M0.2 spike results"): `wsl.exe --exec` is fast once the distro runs (about 90 ms) but a stopped distro takes about 3 s to start; `--exec` has a minimal PATH, so `nvidia-smi` and `nvcc` are only found through a login shell or absolute paths; `/tmp` is a tmpfs wiped on restart; reading and writing through `\\wsl.localhost\<distro>\...` works but Windows file-change events do not arrive, while polling does; killing `wsl.exe` left no orphan and a Linux-side `timeout` also worked.

## Decision
1. **Targets.** A lesson runs on one of two targets: `host` (the OS the app runs on) or `linux`. On Windows, `linux` is a WSL2 distro; on Linux it is the host itself; on macOS it is unsupported for now (health check says so). Courses name the target, never a distro.
2. **Where it is set.** `[run] target` in `lesson.toml`, with a default in the course's `course.toml` `[run]`; resolution is lesson, then course, then `host`. The distro and user come from the user's `config.toml` (`[targets.linux]`), not from course files: a default distro plus an optional per-course override, so any installed distro works and a course never cares which one. `Settings > Targets` lists the installed distros (`wsl.exe -l -q`, whose output is UTF-16) and lets the user pick.
3. **Progress is target-independent.** One event log on the host, keyed by `(course_id, lesson_id)`. XP, level, streak, skills and the heatmap never read the target. Events may carry `target` as informational metadata only.
4. **`core` stays pure.** The target is data on the run request. `TestRunner`, `Workspace` and `Opener` ports take it; the Rust host picks the adapter. `core` still never joins paths.
5. **Linux target mechanics (host adapter).**
   - The learner workspace and the temp execution directory live inside the distro's home filesystem (never `/mnt/c`, never `/tmp`). The host reaches them through the `\\wsl.localhost` share.
   - Commands run as `wsl.exe -d <distro> --exec` with an argument list, wrapped in Linux `timeout -k`, plus a host-side kill as backstop. The environment is rebuilt from a whitelist, as for `host`.
   - The host keeps the distro alive (a long-running child) while a Linux lesson is open, and shows "starting WSL" on a cold start.
   - File watching on this target is polling (design target 250 ms; the spike saw a write in 120 ms at 100 ms polling), not OS events.
   - "Open in Zed" uses `zed --wsl <user>@<distro> <path>`.
   - Health (`Settings > Health`): WSL present, distro configured and startable, and for `requires.gpu` a `nvidia-smi` check run on the target.
6. **Shell use (the one exception).** To find the user's PATH (compilers, conda, `~/.cargo/bin`) the runner executes commands through the account's login shell in the distro (bash, zsh, dash or busybox sh; read once with `getent passwd`, falling back to `/bin/sh`) using a safe argument form: `<shell> -lc 'exec "$@"' _ prog arg...` (the spike verified this with bash; no string interpolation; the spike verified arguments with spaces, `$` and `;` arrive verbatim). The "app must not call `bash`" rule in `AGENTS.md`/`CLAUDE.md` covers the host; inside the Linux target the distro's own login shell is allowed, only in this argument-safe form and never with a command string. Rejected alternative: a configured PATH list passed through `env` (simpler, weaker). The Health check verifies the distro has `timeout` (coreutils or busybox) and a usable login shell, and explains the fix if not.
7. **One place, no seams (requirement).** Running a lesson on Windows or in any Linux distro must feel like the same app: one window, no terminals. On Windows every spawned child process (`wsl.exe`, the runner, `ffmpeg`) is created without a console window (`CREATE_NO_WINDOW`), so nothing flashes. The execution target is a small badge on a lesson, never a mode to switch into. `Continue` on Home resumes the last lesson wherever it runs: the app starts the distro if needed, shows "starting Linux" inline, and opens the same quest screen. Workspace sync, path translation and distro start are invisible. The only intentional second window is the optional "Open in Zed" for large projects.

## Consequences
- Linux-only courses become first-class, and one app, one progress record covers both worlds.
- The runner has two adapters behind one contract test suite; the Linux one is the harder one (startup, polling, path translation).
- Per-run overhead on the Linux target was about 90 ms measured for a bare command; a cold distro adds about 3 s once. The keep-alive shipped in M2.5 as a precaution (WSL may stop an idle distro): a refcounted `sleep` child in a Windows job object, held while a Linux lesson is open and released when the last one closes or the app exits — the app's own death frees the distro either way. One discovery: `wsl.exe` must keep its Windows environment (emptying it breaks the RPC handshake), so a run's environment is isolated with `WSLENV=""` plus the request's whitelist, not by clearing the environment.
- A lesson's workspace is keyed by `(course, lesson, target)`; changing a lesson's target creates a new workspace from `starter/` (confirmation required).
- Formats gain an optional `target` field. `format_version` 1 is not yet implemented (roadmap M1.1), so it lands in version 1 with no migration; after M1.1 any such change needs a bump. This argument holds only while M1.1 is unticked; if this ADR is rejected, remove `target`, L014 and C008 from the specs and from M1.1.
- No in-distro helper server (VS Code Remote style): the host drives `wsl.exe` per run. Revisit only if latency or watching proves unusable.
- Isolation is unchanged and honest: lesson code runs with the user's privileges inside the distro (`test-runner.md`).

## Alternatives considered
- Run the whole app inside WSL: loses the native Windows window and the single host event log.
- Treat WSL only as a path the Windows host can read ("reached from the host"): cannot run Linux-only toolchains.
- Docker as the Linux target: heavier, GPU setup is harder; stays a future idea.
- Per-course target only: simpler, but mixed courses (a Windows lesson, then a Linux one) are plausible.
