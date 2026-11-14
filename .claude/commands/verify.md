---
description: Run lint, types, layer contracts, tests (TS and Rust); summarize failures
---

Run these in order and stop at the first group that fails to fix it before continuing:

1. `pnpm lint`
2. `pnpm typecheck`
3. `pnpm deps` (dependency-cruiser layer contracts)
4. `pnpm test`
5. In `src-tauri`: `cargo fmt --check`, `cargo clippy -- -D warnings`, `cargo test`

If a tool is not set up yet (early milestones), say which one is missing instead of skipping silently.
Report: pass/fail per step, and for failures the smallest fix. Do not change specs or tests to make checks pass.

`pnpm e2e` (real-WebView flows, Windows only, slow: builds a debug app) is separate and is not part of this command; run it on its own for UI, host-command or theme changes.
