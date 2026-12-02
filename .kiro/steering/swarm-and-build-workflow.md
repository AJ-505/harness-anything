---
inclusion: always
---

# Building with the OSA pipeline and the build swarm

Repo-wide rules live in `.kiro/steering/harness-anything.md`. This file covers how work is planned and built.

## Where the swarm code is

The build swarm (SW5) is OSA engine work, not code in this repository at this base. `src/osa/` here has no `parallel-*.ts` files and no golden file. `.kiro/specs/harnessify-desktop/design.md` § 13 records SW5 as in progress, with `build.parallel.enabled` only adding a warning. The rules below apply when that code is ported here, and to any OSA build run against this repo.

## Spec first

- Plan and spec before code: `osa_plan`, `osa_spec`, `osa_build`, with a confirmation before each stage (see `README.md`, "Use as a Kiro power"). From the CLI, `osa --spec-only` stops after the spec.
- A phase spec that may be built in parts splits into `## Part A` to `## Part D` sections. Each part has exactly one `Files:` line with the repo-relative paths it may write, comma or semicolon separated.
- Parts are independent. No two parts name the same file, or a folder holding another part's file. A part never writes outside its own `Files:` line.
- Leave shared files out of parts: a manifest or lockfile, any `tsconfig*.json`, anything under `runs/` or `.osa/`. In the engine, naming one forces a one-part-at-a-time build.

## The swarm is off by default

- Parts run at the same time only when `build.parallel.enabled` is true AND a passing gate record exists for the exact OSA build that is running. Otherwise the build runs one part after another, which is the safe path.
- The gate record lives in the user's OSA folder, never in a project. Only the gate harness writes it. Never create, copy or edit a gate record by hand, and never set `build.parallel.enabled` to get speed.
- Never edit `src/osa/parallel-off-baseline.golden.json`. It records the build with the swarm off, taken before the parallel wiring. Re-record it only on purpose, on a new base, and say so in the PR.

## When something goes wrong

- Never restart a part from its starting commit. A stopped or failed part resumes at the turn that did not finish.
- Never delete a part worktree or its branch by hand, and never use `git worktree remove --force` or `git branch -D`. Kept worktrees hold work.
- A merge conflict between parts stops the run for the person. Report the conflicting paths and the parts they came from. Do not resolve it by widening a part's `Files:` line.
- Never edit files under `runs/<id>/` or `.osa/runs/<id>/` to force a state.
