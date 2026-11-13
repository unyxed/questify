# Performance

The app must stay fast while it grows. Performance is tested like behavior: each budget is a failing test, not a wish.

## How it works

- `pnpm perf` builds the desktop bundle, runs `packages/perf` (vitest, files `*.perf.ts`, one at a time) and the Rust `perf_*` tests in release mode.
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
| Bundle | JavaScript raw / gzip | 1.20 MB / 381 kB | 1.5 MB / 480 kB |
| Bundle | CSS raw | 21 kB | 40 kB |

Known finding: the in-memory repo re-sorts all keys per listing, so loading is quadratic in the test double (not in production adapters). A real-adapter load benchmark belongs with the host file adapter.

## Budgets each milestone must add (part of its "Done when")

| Milestone | Budget |
|---|---|
| M3.1 event log | append 1 event < 5 ms; open + replay 100k events < 1 s; file size per event bounded |
| M3.2 projections | fold 100k events < 200 ms; incremental update for one event < 1 ms |
| M3.4 Home | cold start to first meaningful paint of Home measured in the built app |
| M4.1 heatmap | 5 years of days renders < 16 ms per frame |
| M6.3 map | 500 nodes + edges, pan/zoom stays < 16.7 ms p95 frame time (headless benchmark) |
| M7.1 scheduler | an idle app runs zero loops (assert no pending timers/rAF) |
| M8 video | seek/chapter switch latency measured, no dropped UI frames while playing |
| M14 | installer size, cold start time, idle memory recorded per OS |

## Principles

- Measure the user-visible loop first: open lesson, edit, run, see results.
- Pure `core` is benchmarked in Node; host code in Rust release tests; UI by render counts and frame time.
- A new screen that pushes the bundle over budget gets code-split, not a bigger budget.
