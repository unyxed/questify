# 0013 - Execution targets: host and Linux (WSL)

Status: proposed (one open point: shell use inside the Linux target, see Decision 6)
Date: 2026-11-12
Amends: 0010 (WSL consequence), 0011 (runner adapters)

## Context
Some lessons (CUDA, kernels, Linux-only toolchains) must run in Linux, not on the Windows host. The owner develops on Windows 11 with an Arch Linux WSL2 distro that has the NVIDIA GPU and CUDA. Code editors handle this seamlessly. Progress, XP, streaks and the skill tree must be identical wherever a lesson runs.

The M0.2 spike measured the facts this decision rests on (`docs/spec/video-playback.md`, "M0.2 spike results"): `wsl.exe --exec` is fast once the distro runs (about 90 ms) but a stopped distro takes about 3 s to start; `--exec` has a minimal PATH, so `nvidia-smi` and `nvcc` are only found through a login shell or absolute paths; `/tmp` is a tmpfs wiped on restart; reading and writing through `\\wsl.localhost\<distro>\...` works but Windows file-change events do not arrive, while polling does; killing `wsl.exe` left no orphan and a Linux-side `timeout` also worked.

## Decision
1. **Targets.** A lesson runs on one of two targets: `host` (the OS the app runs on) or `linux`. On Windows, `linux` is a WSL2 distro; on Linux it is the host itself; on macOS it is unsupported for now (health check says so). Courses name the target, never a distro.
2. **Where it is set.** `[run] target` in `lesson.toml`, with a default in the course's `course.toml` `[run]`; resolution is lesson, then course, then `host`. The distro and user come from the owner's `config.toml` (`[targets.linux]`), not from course files.
3. **Progress is target-independent.** One event log on the host, keyed by `(course_id, lesson_id)`. XP, level, streak, skills and the heatmap never read the target. Events may carry `target` as informational metadata only.
4. **`core` stays pure.** The target is data on the run request. `TestRunner`, `Workspace` and `Opener` ports take it; the Rust host picks the adapter. `core` still never joins paths.
5. **Linux target mechanics (host adapter).**
   - The learner workspace and the temp execution directory live inside the distro's home filesystem (never `/mnt/c`, never `/tmp`). The host reaches them through the `\\wsl.localhost` share.
   - Commands run as `wsl.exe -d <distro> --exec` with an argument list, wrapped in Linux `timeout -k`, plus a host-side kill as backstop. The environment is rebuilt from a whitelist, as for `host`.
   - The host keeps the distro alive (a long-running child) while a Linux lesson is open, and shows "starting WSL" on a cold start.
   - File watching on this target is polling (design target 250 ms; the spike saw a write in 120 ms at 100 ms polling), not OS events.
   - "Open in Zed" uses `zed --wsl <user>@<distro> <path>`.
   - Health (`Settings > Health`): WSL present, distro configured and startable, and for `requires.gpu` a `nvidia-smi` check run on the target.
6. **Open point (needs the owner).** To find the user's PATH (`nvcc`, conda, `~/.cargo/bin`) the runner executes commands through the distro's login shell using a safe argument form: `bash -lc 'exec "$@"' _ prog arg...` (no string interpolation; the spike verified arguments with spaces, `$` and `;` arrive verbatim). `CLAUDE.md` says the app must not call `bash`. This ADR reads that rule as covering the host, not the Linux target's own environment. Until the owner confirms or rejects that reading, this ADR stays `proposed`. The alternative is a configured PATH list passed through `env`, which is simpler and weaker.

## Consequences
- CUDA and other Linux-only courses become first-class, and one app, one progress record covers both worlds.
- The runner has two adapters behind one contract test suite; the Linux one is the harder one (startup, polling, path translation).
- Per-run overhead on the Linux target was about 90 ms measured for a bare command (the real wrapper with `timeout` and the environment rebuild is not measured yet); a cold distro adds about 3 s once. Whether WSL shuts the distro down after idle was not measured, so the keep-alive is a precaution to verify in M2.5. Child processes of children (grandchildren) on the Windows host are also unmeasured and are an M2.2 item.
- A lesson's workspace is keyed by `(course, lesson, target)`; changing a lesson's target creates a new workspace from `starter/` (confirmation required).
- Formats gain an optional `target` field. `format_version` 1 is not yet implemented (roadmap M1.1), so it lands in version 1 with no migration; after M1.1 any such change needs a bump. This argument holds only while M1.1 is unticked; if this ADR is rejected, remove `target`, L014 and C008 from the specs and from M1.1.
- No in-distro helper server (VS Code Remote style): the host drives `wsl.exe` per run. Revisit only if latency or watching proves unusable.
- Isolation is unchanged and honest: lesson code runs with the owner's privileges inside the distro (`test-runner.md`).

## Alternatives considered
- Run the whole app inside WSL: loses the native Windows window and the single host event log.
- Treat WSL only as a path the Windows host can read ("reached from the host"): cannot run CUDA toolchains.
- Docker as the Linux target: heavier, GPU setup is harder; stays a future idea.
- Per-course target only: simpler, but mixed courses (a Windows lesson then a CUDA lesson) are plausible.
