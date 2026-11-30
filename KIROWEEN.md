# Kiroween 2026 submission notes

Category: **Frankenstein**. A Kiro power that stitches seemingly incompatible pieces into one unexpectedly powerful monster: a provider-agnostic one-shot coding harness (OSA base harness) repackaged as a Kiro Agent Plugin, running inside Kiro itself.

## What this repo ships

- `plugin.json`: Agent Plugins 1.0.0 manifest (name `harness-anything`).
- `mcp.json`: stdio MCP server `harness-anything` -> `node src/cli/main.ts mcp` (no build step; Node 22.18+ type stripping). `npm ci` required once in the power root.
- `POWER.md`: legacy-format steering entry point (kept alongside `plugin.json` for older Kiro versions).
- `skills/harness-anything/SKILL.md`: agent skill teaching Kiro when and how to use the 14 MCP tools.
- `.kiro/steering/`: Kiro steering for this repo. `/.kiro` is present and not gitignored, per Kiroween rules.

## Frankenstein fit

One power bundles MCP tools + steering + skills + memory; inside, the harness itself stitches provider CLIs (Claude Code, Codex CLI, Antigravity CLI, OpenCode, Copilot CLI), git worktrees, spec locking with fingerprints, independent review, code search, and dual memory. Kiro drives the monster; the monster can itself drive other agents.

## How Kiro is used

- Kiro CLI / IDE installs this power from a local path or GitHub URL (`kiro-cli powers install <path>`).
- The `harness-anything` MCP server gives Kiro `osa_plan`, `osa_spec`, `osa_build`, `osa_cancel`, `osa_status`, `code_search`, `memory_*`, `doctor`, `evidence`, `run`, `drive`.
- Kiro steering in `.kiro/steering/`; this power's skill in `skills/`.
- Kiro drives the power; inside, `osa` dispatches to Claude Code, Codex CLI, Antigravity CLI, OpenCode, or Copilot CLI. Kiro CLI as an `osa` provider is a planned port, not shipped.

## Kiroween requirement checklist

- [x] Built with Kiro in mind; power installable in Kiro CLI v3 (`kiro-cli powers install`).
- [x] `/.kiro` at repo root, not gitignored.
- [x] Working software; no secrets; `npm run check` passes.
- [ ] Kiroween also requires a **public GitHub repo with an open source license**. This repo is currently private + proprietary. Publishing and relicensing is a separate decision for the repo owner; nothing in this PR changes licensing.
- [ ] Devpost submission (video <= 3 min on YouTube, app URL, write-up on Kiro usage, public repo URL) is manual; this PR only prepares the power.

## Test evidence

See `docs/KIRO_POWER_TEST.md` for the `kiro-cli powers install` + live chat verification performed against Kiro CLI 2.37.1.
