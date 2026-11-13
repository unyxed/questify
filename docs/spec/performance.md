# Performance

The app must stay fast while it grows. Performance is tested like behavior: each budget is a failing test, not a wish.

## How it works

- `pnpm perf` builds the desktop bundle, runs `packages/perf` (vitest, files `*.perf.ts`, one at a time) and the Rust `perf_*` tests in release mode.
- Rust timing tests (`perf_*`) are `#[ignore]`d in a plain `cargo test` (a debug build on a busy CI disk makes them flaky) and run by `pnpm perf` in release mode, one at a time.
- Every test prints `[perf] name: measured (budget N)` so CI logs keep a history.
- A budget is a ceiling ~5-10x above the measured baseline (CI machines are noisy). `PERF_FACTOR=3` scales time budgets for a slow machine. Never loosen a budget to make a run pass; fix the code, or write down why the baseline legitimately moved.
- Scaling tests compare 10x input against a time ratio (linear is 10x; the test allows 30x), which catches accidental O(n^2) without depending on machine speed.
- CI runs `pnpm perf` on Windows and Ubuntu (the `perf` job). It is a separate job so a timing flake never hides a real failure.

## Budgets now (baseline measured 2026-11-13, Windows 11)

| Area | Test | Baseline | Budget |
|---|---|---|---|
| Course validation | 50 / 500 lessons (pure validator) | 0.1 / 0.3 ms | 10 / 40 ms |
| Course validation | scaling 50 -> 500 | x6 | < x30 |
| Course load | 500 lessons through the port (in-memory repo) | 1.5 s | 5 s |
| Runner | trivial lesson run, Node adapter | 41 ms | 500 ms |
| Runner | trivial lesson run, Rust adapter | 46 ms | 500 ms |
| Event log | append one event (Rust, SQLite, durable; waits for the disk) | 0.9 ms (about 26 ms on a shared CI disk) | 20 ms (x3 in CI) |
| Event log | open + read 100k events (Rust) | 57 ms | 1000 ms |
| Event log | parse, validate and fold 100k events (core) | 23 ms | 300 ms |
| Event log | load scaling 10k -> 100k | x12 | < x30 |
| Progress | project (XP, level, streak, lesson status) 100k events | 34 ms | 200 ms |
| Progress | projection scaling 10k -> 100k | x9 | < x30 |
| Progress | record a passing submit (2 events, re-projected) on a 100k-event history | 54 ms | 250 ms |
| Theme | resolve a glass theme (clamp, derive surfaces, raise the tint over a bright 4-color backdrop) | 0.1 ms | 2 ms |
| Stats | totals, per-course progress and weakest lessons for 2800 lessons | 0.8 ms | 8 ms |
| Heatmap | build the model for 5 years (260 weeks, 1820 cells) | 0.4 ms | 2 ms |
| Heatmap | scaling 26 -> 260 weeks | x9 | < x30 |
| Bundle | JavaScript raw / gzip | 1.20 MB / 381 kB | 1.5 MB / 480 kB |
| Bundle | CSS raw | 21 kB | 40 kB |

Known finding: the in-memory repo re-sorts all keys per listing, so loading is quadratic in the test double (not in production adapters). A real-adapter load benchmark belongs with the host file adapter.

## Budgets each milestone must add (part of its "Done when")

| Milestone | Budget |
|---|---|
| M3.5 theme | applying a theme to the document < 16 ms (manual, in the running app; resolving it is already a test, see above) |
| M3.5 glass | frame time with glass on, on a real machine, p95 < 16.7 ms while scrolling a long list (manual, recorded in this file); automatic fallback when worse (motion.md) |
| M3.4 Home | cold start to first meaningful paint of Home measured in the built app |
| M4.1 heatmap | drawing 5 years of cells < 16 ms per frame (manual, in the running app; the model is already a test, see above) |
| M6.3 map | 500 nodes + edges, pan/zoom stays < 16.7 ms p95 frame time (headless benchmark) |
| M7.1 scheduler | an idle app runs zero loops (assert no pending timers/rAF) |
| M8 video | seek/chapter switch latency measured, no dropped UI frames while playing |
| M14 | installer size, cold start time, idle memory recorded per OS |

Event size is bounded by the 64 kB payload cap in the host (`spec/event-log.md`); real events are a few hundred bytes.

## Principles

- Measure the user-visible loop first: open lesson, edit, run, see results.
- Pure `core` is benchmarked in Node; host code in Rust release tests; UI by render counts and frame time.
- A new screen that pushes the bundle over budget gets code-split, not a bigger budget.
