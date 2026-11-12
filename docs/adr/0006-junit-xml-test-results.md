# 0006 - JUnit XML as the test result contract

Status: accepted
Date: 2026-11-12

## Context
Courses will cover several languages (Python, Go, C++, Rust, CUDA, others). The runner needs one way to read results without per-language parsers in the core.

## Decision
A lesson's test command must produce a JUnit XML file at a path the runner provides (`$QUESTIFY_RESULTS`). The runner parses it into `TestReport`. If a toolchain lacks native JUnit output, the lesson uses a thin reporter or converter documented in its language preset. Exit code alone is a fallback with reduced detail.

## Consequences
- One parser; language support grows by adding presets, not code paths.
- Per-test names and messages are available for the UI and hints.
- Lessons for niche toolchains may need a small shim.

## Alternatives considered
- Custom JSON protocol: more control, but every language needs a custom reporter.
- Parse human-readable output: brittle.
