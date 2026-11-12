# 0002 - Hexagonal layers enforced by import contracts

Status: accepted (amended by 0011)
Date: 2026-11-12

## Context
The owner expects many ideas over time. Agent-written code drifts toward tangled imports unless boundaries are mechanical.

## Decision
Layout per `docs/architecture.md`: `domain`, `ports`, `app` (in `packages/core`), adapters (Rust host and Node CLI), `ui` (`apps/desktop`), with composition only in `bootstrap.ts`. Encode the allowed import directions as dependency-cruiser contracts (originally import-linter, see ADR 0011) and run them in `/verify` and CI.

## Consequences
- Any layer can be tested with fakes of the layers below; UI can be replaced; adapters can be swapped (new AI provider = one module).
- Slightly more files and indirection up front.
- Violations fail a check instead of relying on review.

## Alternatives considered
- Flat package: faster at first, collapses at scale.
- Convention only (no tooling): drifts under agent-written code.
