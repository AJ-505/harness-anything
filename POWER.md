---
name: "harness-anything"
displayName: "Harness Anything"
description: "A plug-and-play AI coding harness as a Kiro power: a three-step plan, spec and build pipeline with independent review, plus code search, memory and evidence tools."
keywords: ["harness", "one-shot", "agent", "coding harness", "osa", "plan", "spec", "build", "review", "memory", "code search", "mcp", "kiro"]
author: "AJ-505"
---

# Harness Anything

Harness Anything is a good coding harness out of the box, plus an optional layer that adapts to how you work. As a Kiro power it adds the `harness-anything` MCP server (the `osa` CLI in MCP mode) and this steering.

## Onboarding

1. Requirements: Node.js 22.18 or newer, git, and at least one AI coding tool already signed in (Claude Code, Codex CLI, Antigravity CLI, OpenCode, or GitHub Copilot CLI; Kiro drives this power but is not yet a provider inside the harness). The target must be a git repository with at least one commit.
2. First activation: the MCP launcher installs the power's dependencies on first start. This usually takes a few seconds. If the install fails, run `npm ci` in the power's own directory, then restart Kiro or re-activate the power. No build step is needed; Node runs the TypeScript sources directly.
3. Health check: call the `doctor` MCP tool with `repo_dir` set to the repository root. Proceed when it returns `ok: true`. `build.status: "missing"` is expected because this power runs sources, and a provider with `authState: "indeterminate"` is not a failure while `ok` is true.

## Tools

MCP server `harness-anything` (namespaced `power-harness-anything-harness-anything` in Kiro after install):

One-shot flow (the Kiroween Frankenstein core):

1. `osa_plan` (step 1): takes `repo_dir` and the person's `prompt`, plus optional `files` and `answers`. Returns the plan (TL;DR, scope, acceptance criteria, tagged assumptions), `plan_sha256`, recommended questions, and the resolved seats. Nothing is locked. Show the plan, risky assumptions first, and get an explicit yes before research. Never answer intake questions for the person. To answer recommended questions, call `osa_plan` again with `answers`; unanswered questions become defaulted assumptions.
2. `osa_spec` (step 2): takes `repo_dir`, `run_id`, the `plan_sha256` from `osa_plan`, and `decision: "go"` (or `"cancel"`). Starts research and spec in the background after the person approved the plan. Typically 15 to 20 minutes. Poll `osa_status`.
3. `osa_status`: when the spec is ready it reports `state: "awaiting_confirmation"` at `stage: "spec"`, with `spec_sha256`, the TL;DR, and risky and defaulted assumptions. `risky_assumptions` holds the plan's risky assumptions and then the spec's own (the spec's are also listed in `spec_risky_assumptions` and labelled "from the spec"). Show every one of them and ask explicitly. It also reports running, finished, stopped, paused, cancelled and interrupted.
4. `osa_build` (step 3): takes `repo_dir`, `run_id`, the `spec_sha256` from `osa_status`, and `decision: "lock"` (or `"cancel"`). Only call it after `osa_status` shows `awaiting_confirmation` at `stage: "spec"` and the person approved the TL;DR. If risky assumptions are present (the plan's or the spec's), set `accept_risky_assumptions: true` only after the person read and accepted each one; `osa_build` refuses while any of them is unaccepted. Never set it yourself. Optional fields: `accepted_assumptions`, `assumption_corrections`, `stop_after_phase`. The build runs in the background for 30 to 60 minutes.
5. Poll `osa_status` until it reports the result. Success is only what `osa_status` reports. `osa_cancel` stops a running run.

Supporting tools:

- `code_search`: search a target repository's code and docs by meaning. Takes `repo_dir`, so it works on any repository. The local index is lexical by default. Retrieval only.
- `memory_read` / `memory_append`: project memory in `.osa/`. `memory_save` / `memory_search`: global memory across projects. Record durable facts, never secrets.
- `doctor`: toolchain, provider and boundary health check.
- `evidence`: read a run's evidence records.
- `run`: dispatch one loopr phase's turn sequence. It needs a full `RunConfig` (`run_id`, `repo_dir`, `executor_providers`, `phase`, `spec_path`, `baby_prd_path`, `context_path`). It is not a one-shot harness. Prefer `osa_plan`, `osa_spec` and `osa_build`.
- `drive`: drive an existing harness session.

## Steering

- The pipeline runs plan, spec, build and independent review in a sandboxed git worktree. Never claim a build succeeded until `osa_status` reports success; a failed check stays failed; do not silence errors.
- Two confirmations are required. The first yes approves the plan and unlocks `osa_spec`. The second yes approves the spec and unlocks `osa_build`. `plan_sha256` and `spec_sha256` tie each yes to exactly the artifact shown. If an artifact changes, re-show it and re-ask.
- Treat run artifacts under `.osa/` and `runs/` as records; do not edit them by hand.
- Kiro drives this power; inside, the harness dispatches to its own provider CLIs (Claude Code, Codex CLI, Antigravity CLI, OpenCode, Copilot CLI). Kiro CLI is also an `osa` provider (`kiro-cli`): name it in `providers.pair` or in `roles` to give it a seat.
- Power steering ships in `dev.kiro/steering/` and applies while the power is active. `.kiro/steering/` in this repository applies only when this repository is the open workspace.
- Nothing in this power changes safety rules: no secrets in memory, no force-pushes, no merging; this power itself never merges anything.

## Reference

See `skills/harness-anything/SKILL.md`, `dev.kiro/INSTRUCTIONS.md`, `docs/osa/OSA_README.md` in the power source, and `KIROWEEN.md` for the Kiroween submission notes.
