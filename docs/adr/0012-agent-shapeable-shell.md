# 0012 - Agent-shapeable shell with a protected core

Status: accepted
Date: 2026-11-12

## Context
The owner wants questify to be reshaped by an agent on request (new layout, theme, widgets, features) without risking the core mechanisms (progress, XP, tests, quality gates). Herdr's desktop app works this way: its layout, sidebar, keys, and themes are plain files an agent can edit, with live reload.

## Decision
Split the app into a **protected core** (compiled into the app) and a **user space** (files in the OS config dir `questify-app/`). Everything visual and most behavior of the shell is data or sandboxed code in user space:

1. themes (tokens), 2. layouts (pane trees, rail, dock), 3. keys and commands, 4. skins (pet sprites, sounds, reward-effect presets), 5. **mods** (sandboxed ES modules using a versioned, permissioned API).

Rules: edits hot-reload; every change is validated before it applies; a broken edit keeps the last good version and reports the error; a mod that crashes repeatedly is disabled; snapshots allow undo. An `AGENTS.md` generated from the live schemas explains all of it to any agent. Details: `docs/spec/customization.md`.

The core is never reachable from user space except through the mod API's read-only view-models and a short list of validated intents.

## Consequences
- Redesigns and extra features become "ask your agent", with a safety net.
- The default look (`design-language.md`) ships as the default user-space files, so it is itself an example.
- Cost: a schema-first shell, a sandbox, and an API to keep stable (`api_version`).
- Mods cannot change XP rules, formats, the runner, or the quality gates. Changing those is a normal code change with specs and ADRs.

## Alternatives considered
- Fork-and-edit the source: powerful, but breaks core guarantees and updates.
- Themes only: safe but too limited for the stated goal.
- Unsandboxed plugins: simplest, but agent-written code could touch progress data or the filesystem.
