---
name: harness-anything
description: Use the Harness Anything power (osa MCP server) for one-shot coding tasks in a git repository. Trigger when the user asks to build, plan, review, or one-shot an app or feature, or mentions osa, harness-anything, kiroween, or frankenstein. Covers osa_plan, osa_spec, osa_build, osa_status, osa_cancel, code_search, memory, doctor, evidence, run and drive tools.
---

# Harness Anything power

The `harness-anything` MCP server provides a full coding harness. Work in a git repository with at least one commit.

## First activation

1. The MCP launcher installs dependencies on first start. If the install fails, run `npm ci` inside the power directory, then restart Kiro or re-activate the power. No build step; Node 22.18+ runs TypeScript directly.
2. Call `doctor` with `repo_dir` = repository root. Proceed when it returns `ok: true`. `build.status: "missing"` is expected, and a provider with `authState: "indeterminate"` is not a failure while `ok` is true.

## One-shot build flow

1. `osa_plan` with `repo_dir` and the person's `prompt` in their own words. Add `files` for context and `answers` for follow-up questions. NOTHING is locked. It returns `plan_sha256`.
2. Show the person the returned plan: TL;DR, acceptance criteria, risky assumptions first, then defaulted and safe assumptions. Ask explicitly. Never answer intake questions for the person. Answer recommended questions by calling `osa_plan` again with `answers`.
3. Only on explicit approval, call `osa_spec` with `repo_dir`, `run_id`, the returned `plan_sha256`, and `decision: "go"`. This starts research and spec in the background.
4. Poll `osa_status` until it reports `state: "awaiting_confirmation"` at `stage: "spec"`. Show the TL;DR and the risky and defaulted assumptions, then ask explicitly. `risky_assumptions` includes the spec's own risky assumptions after the plan's (also in `spec_risky_assumptions`, labelled "from the spec"): show every one.
5. Only on explicit approval, call `osa_build` with `repo_dir`, `run_id`, the `spec_sha256` from `osa_status`, and `decision: "lock"`. If risky assumptions are present (the plan's or the spec's), set `accept_risky_assumptions: true` only after the person read and accepted each one. Optional: `accepted_assumptions`, `assumption_corrections`, `stop_after_phase`.
6. Poll `osa_status`. Success is only what `osa_status` reports. `osa_cancel` cancels.
7. Independent review happens inside the pipeline; do not skip it. Read `evidence` for what was checked.

## Supporting tools

- `code_search` searches a target repository's code and docs by meaning. It takes `repo_dir` and works on any repository; the local index is lexical by default.
- `memory_read` / `memory_append` for project memory; `memory_save` / `memory_search` for global memory. Never store secrets.
- `run` dispatches one loopr phase's turn sequence and needs a full `RunConfig`; it is not a one-shot harness. `drive` for an existing session; `doctor` for health; `evidence` for run records.
- Prefer `osa_plan`, `osa_spec` and `osa_build` over `run` when the person wants a reviewed one-shot build.

## Never

- Never claim done without `osa_status` success or evidence.
- Never merge, push, or publish; this power does not merge anything.
- Never put secrets in prompts, memory, or commits.
