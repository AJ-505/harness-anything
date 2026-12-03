# Harness Anything

A good coding harness out of the box, plus an optional layer that adapts it to how you work, assembled from the best
pieces already out there, and runnable on any agent.

## Status

Early. Read this table before assuming a feature exists.

| Part | State |
|---|---|
| Base harness: plan, spec, build, independent review, memory, code index | **Working** (inherited from OSA, see below) |
| Pre-mortem review agent | **Working**, on by default (`premortem.mode: "off"` disables it), see [docs/osa/PREMORTEM.md](docs/osa/PREMORTEM.md) |
| Formal-verification gates | Planned |
| Adapt layer: Profile, Scout, Match, Assemble, Port, Prove | Planned |
| Kiro power (Agent Plugins 1.0.0: MCP tools, skills, steering) | **Working**, see [Use as a Kiro power](#use-as-a-kiro-power) |
| Kiro port (Kiro CLI as an `osa` provider) | **Working** (carried from OSA, see [PRIOR_WORK.md](PRIOR_WORK.md)): provider id `kiro-cli`, usable as a seat or role; prompt sent on standard input |

The design is in [docs/harness-anything-v1.md](docs/harness-anything-v1.md).

## The idea

1. **Base harness.** Plug and play. It works without adapting anything.
2. **Adapt layer.** Only when you ask: it profiles your project, finds skills, hooks and rules that fit, explains why,
   waits for your approval, assembles them under a token budget, writes them out for your agents, and shows what a
   piece changed on your own tasks.

## Quick start

You need Node.js 22.18 or newer, git, read access to this private repository, and at least one AI coding tool
already signed in (Claude Code, Codex CLI, Antigravity CLI, OpenCode or GitHub Copilot CLI).

```
git clone https://github.com/AJ-505/harness-anything
cd harness-anything
npm ci
npm run build
npm link
```

The command is still `osa`:

```
osa doctor                  # shows which of your tools it can use
cd your-project             # a git repository with at least one commit
osa "Build a command line tool that counts the words in text files and prints a total"
```

Full usage of the base harness (MCP server, stages, configuration, exit codes) is in
[docs/osa/OSA_README.md](docs/osa/OSA_README.md).

## Use as a Kiro power

This repository is also a Kiro power (Agent Plugins 1.0.0). Install it from the repository root:

```
kiro-cli powers install /path/to/harness-anything
```

The first start installs the power's dependencies automatically, then connects the `harness-anything` MCP server. Ask Kiro to use the harness-anything power, or to plan, spec and build a feature. Kiro then follows the three-step flow: `osa_plan`, `osa_spec`, `osa_build`, with an explicit confirmation before each stage.

- Power overview and steering: [POWER.md](POWER.md), [dev.kiro/INSTRUCTIONS.md](dev.kiro/INSTRUCTIONS.md), [dev.kiro/steering/harness-anything.md](dev.kiro/steering/harness-anything.md).
- Skill: [skills/harness-anything/SKILL.md](skills/harness-anything/SKILL.md).
- Kiroween submission notes and the remaining owner decisions: [KIROWEEN.md](KIROWEEN.md).
- Live test evidence: [docs/KIRO_POWER_TEST.md](docs/KIRO_POWER_TEST.md).

## Built on OSA

The base harness is [OSA (One-Shot Anything)](https://github.com/Kaide-LABS/osa), imported as pre-existing code.
[PRIOR_WORK.md](PRIOR_WORK.md) says exactly what was imported and where new work starts.

A second import (2026-12-03) brought OSA's later work in, listed in PRIOR_WORK.md with its commit range:

- Turn retry after a network outage, exact-turn resume with a turn ledger, stall detection, and cut-off work kept.
- Per-role seats (`roles`, with a `premortem` role for Harnessify's pre-mortem), and changing seats at the approval gate.
- A per-phase test-suite gate with test-command detection and approval, per-run measurements, light and full
  process levels, and an acceptance-criteria mapping check (see [docs/osa/DEFAULT_CHANGES.md](docs/osa/DEFAULT_CHANGES.md)).
- A provider pool with research and spec swarms (only when a pool is set), limit fallback (off by default) and a
  red-team agent on the spec (off by default).
- Approval of every risky assumption, the spec's own included (`spec_risky_assumptions`).
- Kiro CLI as a provider (`kiro-cli`).
- The `harnessify` command (`watch`, `status`, `resume`, `cancel`, `--notify`) beside `osa`, and a user-level
  defaults file (`~/.osa/config.json` or `OSA_USER_CONFIG`).

OSA's own README, with these features, is kept at [docs/osa/OSA_README.md](docs/osa/OSA_README.md).

## Licence

Proprietary. All rights reserved. See [LICENSE](LICENSE).

The parts imported from OSA keep their MIT licence. The notice is in [LICENSE](LICENSE) and
[docs/osa/ATTRIBUTION.md](docs/osa/ATTRIBUTION.md).
