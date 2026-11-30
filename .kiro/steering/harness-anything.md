---
inclusion: always
---

# Harness Anything steering

- This repository is also a Kiro power. Power manifest: `plugin.json`, MCP server: `mcp.json` (`harness-anything`, stdio `node src/cli/main.ts mcp`), steering `POWER.md`, skill `skills/harness-anything/SKILL.md`. Keep them accurate when changing CLI flags, tool names, or MCP registration.
- The MCP tool list is defined in `src/mcp/server.ts` (`buildMcpServer`); update `POWER.md`, `skills/harness-anything/SKILL.md`, and `mcp.json` together with any change there.
- Ground rules from `CONTRIBUTING.md` still apply: Node 22.18+ type stripping, no comments in code, `npm run check` must pass (typecheck + tests + boundary scan).
- No m-dashes in any communication. No self-attribution in commits or PRs.
