---
name: "harness-anything"
displayName: "Harness Anything"
description: "A plug-and-play AI coding harness as a Kiro power: one-shot plan, spec, build and independent review, code search, memory and evidence tools."
keywords: ["harness", "one-shot", "agent", "coding harness", "osa", "plan", "build", "review", "spec", "memory", "code search", "mcp", "kiro"]
author: "AJ-505"
---

# Harness Anything

Harness Anything is a good coding harness out of the box, plus an optional layer that adapts to how you work. As a Kiro power it adds the `harness-anything` MCP server (the `osa` CLI in MCP mode) and this steering.

## Onboarding

1. Requirements: Node.js 22.18 or newer, git, and at least one AI coding tool already signed in (Claude Code, Codex CLI, Antigravity CLI, OpenCode, or GitHub Copilot CLI; Kiro drives this power but is not yet a provider inside the harness). The target must be a git repository with at least one commit.
2. First activation: run `npm ci` in the power's own directory so `zod` and `@modelcontextprotocol/sdk` are installed. No build step is needed; Node runs the TypeScript sources directly. If `npm ci` fails, stop and tell the person; do not install anything globally without asking.
3. Health check: call the `doctor` MCP tool with `repo_dir` set to the repository root, or run `node <power-root>/src/cli/main.ts doctor`. Every check must pass before trusting the other tools.

## Tools

MCP server `harness-anything` (namespaced `power-harness-anything-harness-anything` in Kiro after install):

One-shot flow (the Kiroween Frankenstein core):

- `osa_plan`: intake only. Returns the plan (TL;DR, acceptance criteria, tagged assumptions) plus a fingerprint of exactly that plan. Nothing is locked. Show the plan to the person and get an explicit yes before building. Never invent answers to the plan's questions; ask the person.
- `osa_spec`: inspect or amend the locked spec for a run. Read it before `osa_build` when a run already has a locked spec.
- `osa_build`: lock THAT exact plan (the fingerprint must match the file on disk; the server refuses risky assumptions that were not explicitly accepted and a fingerprint that does not match) and run the whole pipeline in the background. Returns at once; poll `osa_status`. Only call after the person explicitly approved the plan shown.
- `osa_status`: read run state from the run's own files; works after server restart. A lost job is reported `interrupted`, not silently successful.
- `osa_cancel`: cancel a running build.

Supporting tools:

- `code_search`: ranked lexical search over this repository's code. Prefer it over guessing paths. Retrieval only.
- `memory_read` / `memory_append`: project memory in `.osa/`. `memory_save` / `memory_search`: global memory across projects. Record durable facts, never secrets.
- `doctor`: toolchain, provider and boundary health check.
- `evidence`: read a run's evidence records.
- `run`: run a single prompt through the full harness once (no lock step). Prefer `osa_plan` + `osa_build` when the person wants review.
- `drive`: drive an existing harness session.

## Steering

- `osa_build` runs the plan -> spec -> build -> independent review pipeline in a sandboxed git worktree. Never claim a build succeeded until `osa_status` reports success; a failed check stays failed; do not silence errors.
- The person confirms the plan in their own chat. The fingerprint ties the yes to exactly that plan; if the plan file changes, re-show it and re-ask.
- Treat run artifacts under `.osa/` as records; do not edit them by hand.
- Kiro drives this power; inside, the harness dispatches to its own provider CLIs (Claude Code, Codex CLI, Antigravity CLI, OpenCode, Copilot CLI). Kiro CLI as an `osa` provider is a planned "Kiro port", not shipped. Prefer steering docs in `.kiro/steering/`, hooks in `.kiro/hooks/`, and this power's own skills over ad-hoc instructions. This power ships `.kiro/steering/`; hooks are read from the target project's `.kiro/hooks/` if present.
- Nothing in this power changes safety rules: no secrets in memory, no force-pushes, no merging; this power itself never merges anything.

## Reference

See `skills/harness-anything/SKILL.md`, `docs/osa/OSA_README.md` in the power source, and `KIROWEEN.md` for the Kiroween submission notes.
