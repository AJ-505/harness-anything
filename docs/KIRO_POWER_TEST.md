# Kiro power test evidence

Date: 2026-11-30. Kiro CLI 2.37.1 (`kiro-cli --version`), agent engine v3, KAS 0.66.70, MCP protocol `2025-11-25`. Power name `harness-anything`, MCP server `power-harness-anything-harness-anything`. Node v24.14.1, git 2.53.0. No source-code changes were needed; only power files were added.

## What was run

1. `kiro-cli powers install <repo root>` -> `Installed power "harness-anything"`. Kiro copied the repo (including `node_modules`) to `~/.kiro/powers/installed/harness-anything`. Manifest `plugin.json`, `mcp.json`, `POWER.md`, `skills/harness-anything/SKILL.md`, `.kiro/steering/` all present in the installed copy.
2. Kiro log `mcp.log`: `mcp.connect.ok` + `mcp.listTools.ok` for server `power-harness-anything-harness-anything`, transport stdio.
3. Scratch git repo in `/tmp/opencode/kiro-test`. `kiro-cli chat --no-interactive --trust-all-tools --trust-workspace`.
   - "List the MCP tools available from the harness-anything power." -> Kiro answered with all 14 tools: `run`, `drive`, `doctor`, `evidence`, `code_search`, `memory_read`, `memory_append`, `memory_save`, `memory_search`, `osa_plan`, `osa_spec`, `osa_build`, `osa_cancel`, `osa_status`. `[tool] Kiro Powers` activation observed.
   - "Call the harness-anything MCP tool named 'doctor'..." -> `[tool] @harness-anything/harness-anything/doctor` status `Completed`; Kiro summarized `ok: true`, `exit_code: 0`, Node in range, git in range, `claude-code` authenticated, `codex-cli` authenticated. One Kiro-side retry hit a transient Kiro model-registry error (`ModelRegistryUnavailableError`, Kiro's own LLM registry, not the power); the retry succeeded.
4. Raw MCP smoke test over stdio against `node src/cli/main.ts mcp` (no Kiro): `initialize`, `notifications/initialized`, `tools/list`, `tools/call doctor` -> `ok: true`. `doctor` requires `repo_dir`. `antigravity-cli` and `copilot-cli` report `authState: indeterminate` when their credentials cannot be observed; this does not fail the power.
5. `npm ci` then `npm run check` (typecheck + full `node:test` suite + `doctor --boundary`) -> exit 0; boundary scan 172 files, 0 violations. A `dist/` build-stamp warning appears because `npm run build` was not run; the power runs TypeScript sources directly and does not need `dist`.
6. `kiro-cli mcp list` does not list power-managed servers (Agent Plugins keep them internal); see `mcp.log`. `kiro-cli mcp status` only inspects user-configured servers.

## What was not tested

- `osa_plan` / `osa_build` end-to-end: those need at least one working provider CLI inside the harness and take tens of minutes; only tool listing and `doctor` were verified live. `claude-code` and `codex-cli` are authenticated on this machine, so a build can run, but it was not needed to prove the power loads.
- Kiro IDE (only Kiro CLI was available); the manifest follows the same Agent Plugins 1.0.0 format.
