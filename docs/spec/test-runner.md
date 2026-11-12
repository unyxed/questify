# Test runner

Runs a lesson's tests against the learner's files and returns a structured report. Port: `TestRunner`; default adapter: the Rust host `runner` command (spawn, env scrub, timeout, output caps); JUnit XML is parsed in `core`.

## Contract (see ADR 0006)

The lesson's command writes JUnit XML to the path given by `{results}` in the command and by the env var `QUESTIFY_RESULTS`. The runner parses it into:

```
TestReport:
  status: passed | failed | error | timeout | crashed
  tests: [ { id, name, outcome: passed|failed|error|skipped, message, duration_ms, visibility: visible|hidden } ]
  stdout_tail, stderr_tail   (capped)
  duration_ms
  truncated: bool
```

If no XML is produced: `crashed` with the tails, or, if the preset allows, a coarse report from the exit code.

## Run vs submit

| | `run` | `submit` |
|---|---|---|
| tests | visible only | visible + hidden |
| awards XP | no | yes if all pass |
| recorded as event | `TestRunFinished(kind=run)` | `TestRunFinished(kind=submit)` (+ `LessonCompleted`) |

Hidden tests are never copied to the workspace; they exist only in the temp execution directory.

## Execution steps

1. Create a fresh temp directory.
2. Copy the learner's workspace files, then the tests (visible; hidden for submit) on top. Tests cannot be overwritten by the learner's files.
3. Build the environment from a whitelist (`PATH`, `PATHEXT`, `SYSTEMROOT`, `SYSTEMDRIVE`, `WINDIR`, `COMSPEC`, `TEMP`, `TMP`, `TMPDIR`, `HOME`, `USERPROFILE`, `LANG`, `LC_ALL`, matched case-insensitively; the same list in both adapters), then the preset's own variables, then `QUESTIFY_RESULTS` and `QUESTIFY_SEED=0`; drop everything else, including API keys.
4. Run the command as an argument list, `shell=False`, `cwd` = temp dir, with a timeout (`run.timeout_seconds`, default 20, max 120).
5. On timeout, kill the whole process tree. **Decided in M2.2:** Windows uses a job object with `KILL_ON_JOB_CLOSE` (also kills a grandchild that outlives a normally exited child; chosen over `taskkill /T /F`, which cannot find children once their parent is gone); Unix gives the child its own process group and sends `SIGKILL` to it. Every Windows child is created with `CREATE_NO_WINDOW`. The Node (CLI) adapter uses `taskkill /T /F` / the process group and cannot kill a Windows grandchild that outlives a normally exited child. Known gap: a grandchild spawned in the instant before the child joins the job.
6. Cap captured output to the last 64 KB per stream (`truncated` is set when anything was cut); a results file over 4 MB is ignored (the run is `crashed`).
7. Parse the XML; classify; delete the temp dir.

## Isolation: be honest

Lesson code runs with the owner's privileges. This is best-effort isolation: temp dir, scrubbed env, timeout, output caps, no shell (the one exception is the Linux target's login shell inside the distro, argument-safe form only, ADR 0013 point 6). It does not block network or file access outside the temp dir. Rules: only run courses you trust or created; `questify validate --check` should be run on any new course before first use; an optional Docker backend is a future idea (see `ideas.md`). The test command comes from the lesson (`lesson.toml`), so checking a course runs its author's code: the in-app course maker must ask for consent before running a course it did not write, never auto-run one.

## Execution targets (ADR 0013)

Each run request carries a resolved `target`: `host` or `linux` (lesson `[run] target`, else course `[run] target`, else `host`). Parsing, XP and events are identical for both; only the adapter differs.

| | `host` | `linux` on Windows (WSL) | `linux` on Linux |
|---|---|---|---|
| spawn | direct, argument list | `wsl.exe -d <distro> --exec ...` via the distro's login shell, argument list (ADR 0013 point 6) | direct |
| env | whitelist | whitelist rebuilt inside the distro | whitelist |
| timeout | process tree kill | Linux `timeout -k` plus host kill of `wsl.exe` | process tree kill |
| exec dir | OS temp | under the distro home (never `/tmp`, never `/mnt/c`) | OS temp |
| file watch | OS events | polling (design target 250 ms; the spike saw a write in 120 ms at 100 ms polling) | OS events |
| `requires.gpu` | host check | `nvidia-smi` run on the target | host check |

`linux` is unsupported on macOS (health check explains). Starting a stopped distro takes about 3 s: the UI shows "starting WSL" and the host keeps the distro alive while a Linux lesson is open. Both adapters must pass the same contract test suite (starter fails, solution passes, timeout, output cap, scrubbed env); the `linux` adapter also gets a small Linux-only fixture lesson. Measurements: `video-playback.md`, "M0.2 spike results".

## Presets (registry; each sets the command and notes)

| Preset | Command sketch | Notes |
|---|---|---|
| `python-pytest` | `python -m pytest -q --junitxml={results}` | built in |
| `go-test` | `gotestsum --junitfile {results} -- ./...` | requires `gotestsum` |
| `cpp-ctest` | `cmake -S . -B build && cmake --build build && ctest --test-dir build --output-junit {results}` | CMake 3.21+ for `--output-junit` |
| `rust-nextest` | `cargo nextest run` with a JUnit profile writing to `{results}` | requires `cargo-nextest` |
| `ts-vitest` | `npx vitest run --reporter=junit --outputFile={results}` | requires Node |
| `cuda-ctest` | like `cpp-ctest`; course sets `requires.gpu = true` and `[run] target = "linux"` | tests skip with a clear message if no GPU |

Verify exact flags against the current tool versions when implementing a preset and add a test that runs the preset against a tiny fixture. Today `core` resolves only `python-pytest` (`domain/presets.ts`); a lesson with another preset and no `run.command` gets S005 ("preset not available yet") from the self-check. The `python-pytest` preset also sets `PYTHONHASHSEED=0`.

## Determinism

- Set a fixed seed env var (`QUESTIFY_SEED`) and language-level seeds where relevant (for example `PYTHONHASHSEED=0`).
- Validation runs the solution twice and compares per-test outcomes; any difference marks the lesson flaky and fails validation.
- Tests must not use wall-clock time or network.

## UI contract

The lesson screen shows per-test rows (visible tests by name; hidden as `hidden test N`), the first failure message, and a collapsible output tail. Running is async and cancellable; the UI never blocks.

## Port shape and classification (M2.2)

The `TestRunner` port is content-based: a `RunRequest` carries the command (argument list), the learner files, the visible tests, the hidden tests (submit only), the preset env, the timeout (1 to 120 s) and the target. The adapter returns a `RawRun` (exit code, timed-out flag, results text or null, output tails, duration, truncated flag) and `core` (`runTests`) parses the JUnit XML and classifies it. Rules, in order: timed out is `timeout`; no usable XML is `crashed`; any errored test is `error`; any failed test is `failed`; otherwise `passed` only if at least one test passed and the process exited 0. An empty run, an all-skipped run, or a nonzero exit with green tests is `error`, so it can never award XP. A test is `hidden` when its JUnit `file` is, or its dotted `classname` starts with, a hidden test file; anything that cannot be placed counts as visible. The host command is `runner_run`; cancelling a run comes with the quest screen (M2.4).

Both adapters run one contract suite built on plain `node` fixture scripts (`packages/cli/fixtures/runner/`, so no pytest is needed): `packages/cli/src/test-runner.contract.ts` for Node, mirrored case by case in `src-tauri/src/runner/tests.rs`.
