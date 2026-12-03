# Suggested additions to KIROWEEN.md

A suggestion only. `KIROWEEN.md` was not edited. If you want them, add these lines to its "How Kiro is used" section after checking each hook in the Kiro IDE.

```
- Spec: `.kiro/specs/harnessify-desktop/` (requirements in EARS form, design, tasks with one PR per task). It was produced by OSA run `94f78d8c` and converted to Kiro's format by hand, not written in Kiro; see `docs/desktop-app/README.md`.
- Steering: `.kiro/steering/` has five files using three inclusion modes: always (`harness-anything.md`, `desktop-app.md`, `swarm-and-build-workflow.md`), fileMatch on TypeScript sources (`testing-and-checks.md`) and manual (`kiro-usage.md`, a guide to Kiro use in this repo).
- Hooks: `.kiro/hooks/` has four hooks: a typecheck on saving a source file, an em dash guard on save, a checks and docs reminder when the agent stops, and a manual "Prepare PR notes" hook that drafts a PR description from OSA run summaries and spot-checks them against the diff. See `.kiro/hooks/README.md`.
```

Before adding them, confirm in Kiro IDE that the Agent Hooks panel lists all four hooks, and that the save hooks fire. Drop the `Manual` hook line if the panel cannot run it.
