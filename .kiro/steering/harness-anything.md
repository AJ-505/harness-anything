---
inclusion: always
---

# Harness Anything steering

- This repository is also a Kiro power. Power manifest: `plugin.json`, MCP launcher: `mcp.json` -> `scripts/mcp-launcher.mjs`, power overview: `dev.kiro/INSTRUCTIONS.md`, power steering: `dev.kiro/steering/`, legacy steering: `POWER.md`, skill: `skills/harness-anything/SKILL.md`. Keep them accurate when changing CLI flags, tool names, or MCP registration.
- The MCP tool list is defined in `src/mcp/server.ts` (`buildMcpServer`). When a tool name or input changes, update `POWER.md`, `skills/harness-anything/SKILL.md`, `dev.kiro/INSTRUCTIONS.md`, and `dev.kiro/steering/` together. `mcp.json` only starts the server and does not list tools.
- Ground rules: Node 22.18+ type stripping, no comments in code (project rule), and `npm run check` must pass (typecheck + tests + boundary scan).
- No m-dashes in any communication. No self-attribution in commits or PRs.
