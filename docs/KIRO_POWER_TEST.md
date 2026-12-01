# Kiro power test evidence

Date: 2026-12-01. Tested commit: `4c7232c` (`kiro: fix the power flow and make a clean install work`). Kiro CLI 2.37.1, agent engine v3, KAS 0.66.70, MCP protocol `2025-11-25`. Node v24.14.1, git 2.53.0. Power name `harness-anything`, MCP server `power-harness-anything-harness-anything`. Later commits change only `KIROWEEN.md` and this evidence file; the runtime power files are identical to `4c7232c`.

## Clean install

1. `git archive HEAD` into `/tmp/opencode/kiro-power-clean`. The copy had no `node_modules`.
2. `kiro-cli powers uninstall harness-anything`, then `kiro-cli powers install /tmp/opencode/kiro-power-clean` -> `Installed power "harness-anything"`.
3. The installed copy at `~/.kiro/powers/installed/harness-anything` had no `node_modules` and did contain `plugin.json`, `mcp.json`, `dev.kiro/INSTRUCTIONS.md`, `dev.kiro/steering/harness-anything.md`, `POWER.md`, `skills/harness-anything/SKILL.md`, and `.kiro/steering/`.
4. `mcp.json` starts `node ${PLUGIN_ROOT}/scripts/mcp-launcher.mjs`. On first start the launcher ran `npm ci --omit=dev` in the power root, then started `node src/cli/main.ts mcp`.
5. Kiro log `~/.kiro/logs/20261201T160106468/mcp.log`: `Connected with transport stdio`, `connectDurationMs: 3426`, `mcp.connect.ok`, `mcp.listTools.ok`, server `power-harness-anything-harness-anything`. After the first start the installed copy had `node_modules`.

## Live Kiro chat test

Scratch git repo `/tmp/opencode/kiro-test2` with one commit. `kiro-cli chat --no-interactive --trust-all-tools --trust-workspace`:

1. "List the MCP tools available from the harness-anything power." -> Kiro activated `Kiro Powers` and listed all 14 tools: `run`, `drive`, `doctor`, `evidence`, `code_search`, `memory_read`, `memory_append`, `memory_save`, `memory_search`, `osa_plan`, `osa_spec`, `osa_build`, `osa_cancel`, `osa_status`.
2. "Call the harness-anything MCP tool named doctor with repo_dir set to /tmp/opencode/kiro-test2..." -> Kiro called `@harness-anything/harness-anything/doctor` (Pending, InProgress, Completed) and reported `ok: true`, `build.status: missing`, and `authState: indeterminate` for `antigravity-cli` and `copilot-cli`. Those are the expected non-failures described in `POWER.md`.
3. Kiro's activation context included `**Steering Files:** harness-anything.md` and the full `dev.kiro/INSTRUCTIONS.md` body. The power overview and the power steering were loaded from `dev.kiro/`, not only the skill.

## Raw MCP checks

Stdio JSON-RPC through `node scripts/mcp-launcher.mjs` in a clean copy with no `node_modules`:

- The launcher installed dependencies and answered `initialize` in 3.5 seconds with serverInfo `osa` 0.5.0, protocolVersion `2025-06-18`.
- Kiro's `mcp.listTools.ok` in the same clean install returned the same 14 tools.

## Repo checks

- `npm run typecheck` -> exit 0.
- `node --test src/kiro-power.test.ts` -> 4 tests pass. The test asserts that every flow document names `osa_plan`, `osa_spec`, `osa_build`, `plan_sha256` and `spec_sha256`, that no flow document mentions a plan fingerprint, that `mcp.json` starts the existing launcher, that `plugin.json` matches `package.json`, and that the Node minimum is 22.18.0.
- `node src/cli/main.ts doctor --boundary` -> boundary 172 files, 0 violations.
- GitHub Actions CI runs the full `npm run check` (typecheck, full `node:test`, boundary scan) on Node 22 and 24 on Ubuntu, macOS and Windows for this PR.

## What was not tested

- Full `osa_plan`, `osa_spec` and `osa_build` end to end inside Kiro. `osa_spec` alone takes 15 to 20 minutes and needs a signed-in provider inside the harness. The schemas and the step order were verified against `src/mcp/tools/osa.ts`, and the new test guards the documented field names.
- Kiro IDE. Only Kiro CLI was available. The power follows the Agent Plugins 1.0.0 format.
