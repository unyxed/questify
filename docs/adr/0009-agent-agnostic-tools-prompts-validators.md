# 0009 - Agent-agnostic work: deterministic tools + prompts + validators

Status: accepted
Date: 2026-11-12

## Context
Course creation (chaptering, practice, tests, skills, roadmaps) must work with any agent (Claude Code, Codex, opencode, local models) and produce consistent quality.

## Decision
Split each job into: (1) deterministic tools for mechanical work, (2) a plain-Markdown prompt for judgment work with strict output schemas, (3) validators and quality gates that decide pass/fail independent of the agent. Prompts live in `prompts/`, are shared by humans and the app, and never rely on agent-specific features. Gate prompts run in fresh contexts with restricted inputs.

## Consequences
- Output quality is enforced by checks, not trust.
- Weaker agents fail visibly at the validator and retry.
- Prompts and schemas are versioned and tested like code.
- More up-front tooling work than "ask the agent".

## Alternatives considered
- Agent-specific skills only: locks to one agent.
- Trust the agent's output: produces slop.
