---
inclusion: manual
---

# How this repository uses Kiro

For judges and contributors. Repo rules are in `.kiro/steering/harness-anything.md`; submission status is in `KIROWEEN.md`.

## Where each piece lives

| Kiro feature | Location | What it does here |
|---|---|---|
| Spec | `.kiro/specs/harnessify-desktop/` | `requirements.md` (EARS criteria), `design.md`, `tasks.md` (one PR per task) for the Harnessify desktop app |
| Steering, always | `.kiro/steering/harness-anything.md`, `desktop-app.md`, `swarm-and-build-workflow.md` | Repo rules, desktop app boundaries, how to build with OSA and the swarm |
| Steering, fileMatch | `.kiro/steering/testing-and-checks.md` | Test order and checks, loaded when a `.ts` file under `src/` or `scripts/` is in play |
| Steering, manual | `.kiro/steering/kiro-usage.md` | This page |
| Hooks | `.kiro/hooks/*.json`, listed in `.kiro/hooks/README.md` | Typecheck on save, em dash guard, checks reminder on stop, PR notes on demand |
| MCP power | `plugin.json`, `mcp.json`, `scripts/mcp-launcher.mjs` | Starts the `harness-anything` MCP server; the tools are defined in `src/mcp/server.ts` |
| Power steering | `dev.kiro/INSTRUCTIONS.md`, `dev.kiro/steering/`, `POWER.md` | What Kiro reads when the power activates |
| Skill | `skills/harness-anything/SKILL.md` | When and how Kiro calls the MCP tools |

Install and live test evidence for the power: `README.md` ("Use as a Kiro power") and `docs/KIRO_POWER_TEST.md`.

## Where the desktop spec came from

The desktop spec was not written in Kiro. OSA run `94f78d8c-0aa2-4e3c-9a73-bd16309f69bf` produced it (plan, research and spec stages, output under `runs/94f78d8c-0aa2-4e3c-9a73-bd16309f69bf/`). It was then converted by hand into Kiro's requirements, design and tasks format. `docs/desktop-app/README.md` gives the full provenance. Treat it as pre-existing work when describing the submission.

## Regenerating or extending the spec with Kiro

1. Open the repo in Kiro IDE and open `.kiro/specs/harnessify-desktop/`.
2. To change scope, edit `requirements.md` in the spec view and ask Kiro to update `design.md` and `tasks.md` from it. Keep requirement numbers stable, because tasks cite them.
3. To start a new feature, create a new spec from the Kiro panel. Kiro writes it to `.kiro/specs/<feature>/`.
4. To build a task, open `tasks.md` and start the task from Kiro. One task is one PR.

The exact Kiro button names above were not checked against kiro.dev, which could not be opened during research (`runs/94f78d8c-0aa2-4e3c-9a73-bd16309f69bf/research/report.md`). Check them in the IDE.
