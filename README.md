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
| Kiro port (steering and hooks) | Planned |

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

## Built on OSA

The base harness is [OSA (One-Shot Anything)](https://github.com/Kaide-LABS/osa), imported as pre-existing code.
[PRIOR_WORK.md](PRIOR_WORK.md) says exactly what was imported and where new work starts.

## Licence

Proprietary. All rights reserved. See [LICENSE](LICENSE).

The parts imported from OSA keep their MIT licence. The notice is in [LICENSE](LICENSE) and
[docs/osa/ATTRIBUTION.md](docs/osa/ATTRIBUTION.md).
