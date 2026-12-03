# Kiroween 2026 submission notes

Category: **Frankenstein**. A Kiro power that stitches seemingly incompatible pieces into one unexpectedly powerful monster: a provider-agnostic one-shot coding harness (OSA base harness) repackaged as a Kiro Agent Plugin, running inside Kiro itself.

## What this repo ships

- `plugin.json`: Agent Plugins 1.0.0 manifest (name `harness-anything`).
- `mcp.json` + `scripts/mcp-launcher.mjs`: stdio MCP server `harness-anything`. The launcher installs dependencies on first start, then runs `node src/cli/main.ts mcp`. No build step; Node 22.18+ type stripping.
- `dev.kiro/INSTRUCTIONS.md`: power overview that Kiro reads on activation.
- `dev.kiro/steering/harness-anything.md`: steering the power brings with it.
- `POWER.md`: legacy-format steering entry point, kept for older Kiro versions.
- `skills/harness-anything/SKILL.md`: agent skill teaching Kiro when and how to use the 14 MCP tools.
- `.kiro/steering/`: workspace steering for this repository. `/.kiro` is present and not gitignored, per Kiroween rules.

## Frankenstein fit

One power bundles MCP tools + steering + skills + memory; inside, the harness itself stitches provider CLIs (Claude Code, Codex CLI, Antigravity CLI, OpenCode, Copilot CLI), git worktrees, spec locking with hashes, independent review, code search, and dual memory. Kiro drives the monster; the monster can itself drive other agents.

## How Kiro is used

- Kiro CLI 2.37.1 (agent engine v3) installs this power from a local path (`kiro-cli powers install <path>`). Kiro IDE can import a power from a GitHub repository URL.
- Activation loads the 14 tools, the skill, `dev.kiro/INSTRUCTIONS.md`, and `dev.kiro/steering/`.
- Live evidence in `docs/KIRO_POWER_TEST.md`: install, `mcp.connect.ok`, `mcp.listTools.ok`, all 14 tools listed in a Kiro chat, and a real `doctor` tool call that returned `ok: true`.
- Kiro drives the power; inside, `osa` dispatches to Claude Code, Codex CLI, Antigravity CLI, OpenCode, or Copilot CLI. Kiro CLI is also an `osa` provider (`kiro-cli`, carried from OSA): it can hold a seat or a role in a run.
- Fuller Kiro usage for the submission (a demo project built through the power while Kiro drives the plan and spec steps) is planned and not yet recorded.

## Kiroween requirement checklist

- [x] Agent Plugins power with `plugin.json`, `mcp.json`, `dev.kiro/`, and `skills/`. Installable in Kiro CLI 2.37.1 (agent engine v3).
- [x] `/.kiro` at repo root, not gitignored.
- [x] Working software; no secrets; `npm run check` passes.
- [x] Kiro usage evidence recorded: install, activation, tool listing, and a live `doctor` call. This proves the power loads; it is not a full build demo.
- [ ] **New Projects Only.** The official submission period runs from 2026-10-30 to 2026-12-04. This repository's first commit is 2026-11-28, inside that period, but the base harness is imported from OSA v0.5.0 (2026-10-24), before it. The rules allow standard frameworks, libraries and starter templates, and require disclosure of any other pre-existing code. Whether this import qualifies is an owner decision and must be stated plainly in the submission.
- [ ] **Disclosure of pre-existing code.** The base harness is imported from OSA v0.5.0 (MIT). `PRIOR_WORK.md` and `README.md` say exactly what was imported and where new work starts. Repeat this disclosure in the Devpost entry.
- [ ] **Public GitHub repo with an open source license visible in the About section.** This repo is currently private and `UNLICENSED`. Publishing and relicensing are owner decisions; nothing in this PR changes licensing.
- [ ] **App URL.** A power has no hosted application. Decide what URL to submit: the repository URL, or a small demo project built by the power.
- [ ] **Demo video, 3 minutes or less, on YouTube.** Show install, activation, and a build driven by Kiro.
- [ ] **Write-up on Kiro usage.** Explain what Kiro did (activation, steering, plan and spec confirmations, tool calls), not only what the harness did.

## Test evidence

See `docs/KIRO_POWER_TEST.md` for the `kiro-cli powers install` and live chat verification performed against Kiro CLI 2.37.1.
