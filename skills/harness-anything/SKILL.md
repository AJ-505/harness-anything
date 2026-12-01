---
name: harness-anything
description: Use the Harness Anything power (osa MCP server) for one-shot coding tasks in a git repository. Trigger when the user asks to build, plan, review, or one-shot an app or feature, or mentions osa, harness-anything, kiroween, or frankenstein. Covers osa_plan, osa_spec, osa_build, osa_status, osa_cancel, code_search, memory, doctor, evidence, run and drive tools.
---

# Harness Anything power

The `harness-anything` MCP server provides a full coding harness. Work in a git repository with at least one commit.

## First activation

1. Run `npm ci` inside the power directory (no build step; Node 22.18+ runs TypeScript directly).
2. Call `doctor` with `repo_dir` = repository root. If any check fails, stop and report; do not work around it.

## One-shot build flow

1. `osa_plan` with `repo_dir` and the person's `prompt` in their own words. Add `files` for context, `answers` for follow-ups. NOTHING is locked.
2. Show the person the returned plan: TL;DR, acceptance criteria, tagged assumptions. Ask explicitly. Never answer intake questions for the person.
3. Only on explicit approval, call `osa_build` with the same repo, prompt and the returned `fingerprint`. Rejected fingerprint or unaccepted risky assumption means re-show and re-ask, never retry blindly.
4. Poll `osa_status`. Success is only what `osa_status` reports. `osa_cancel` cancels.
5. Independent review happens inside the pipeline; do not skip it. Read `evidence` for what was checked. `osa_spec` reads or amends the locked spec of a run.

## Supporting tools

- `code_search` before guessing paths.
- `memory_read` / `memory_append` for project memory; `memory_save` / `memory_search` for global memory. Never store secrets.
- `run` for a one-shot without the lock step; `drive` for an existing session; `doctor` for health; `evidence` for run records.

## Never

- Never claim done without `osa_status` success or evidence.
- Never merge, push, or publish; this power does not merge anything.
- Never put secrets in prompts, memory, or commits.
