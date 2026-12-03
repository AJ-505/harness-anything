# Harness Anything

Harness Anything is a coding harness that runs a reviewed one-shot pipeline inside a git repository. This power adds the `harness-anything` MCP server, a skill for the pipeline, and steering for its safety rules.

## What it covers

- `osa_plan`, `osa_spec`, `osa_build`: a three-step plan, spec and build pipeline with independent review.
- `osa_status`, `osa_cancel`: progress and control for background runs.
- `code_search`: meaning-based search over any repository.
- `memory_read`, `memory_append`, `memory_save`, `memory_search`: project and global memory.
- `doctor`, `evidence`, `run`, `drive`: health, run records, one-phase dispatch, and existing sessions.

## Where to start

Call `doctor` with `repo_dir` set to the repository root. Proceed when it returns `ok: true`; `build.status: "missing"` and an `indeterminate` provider state are expected and are not failures.

Then follow `skills/harness-anything/SKILL.md`: `osa_plan` returns `plan_sha256`, show the plan and get an explicit yes, run `osa_spec` with that hash, wait for `awaiting_confirmation` at the spec stage, show the TL;DR and every risky assumption (the plan's and the spec's own, `spec_risky_assumptions`) and get an explicit yes, then run `osa_build` with the `spec_sha256`. Never skip the spec step. Never claim success without `osa_status`.
