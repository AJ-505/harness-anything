import { spawn } from "node:child_process";
import { chmodSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

const SHIM_DIR = fileURLToPath(new URL("./shims", import.meta.url));
const CLAUDE = join(SHIM_DIR, "claude.mjs");
const CODEX = join(SHIM_DIR, "codex.mjs");
const GEMINI = join(SHIM_DIR, "gemini.mjs");

interface DirectResult {
  code: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}

function runWithStdin(
  file: string,
  args: string[],
  stdin: string,
  env: NodeJS.ProcessEnv = {},
  timeoutMs = 8_000,
): Promise<DirectResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { stdio: ["pipe", "pipe", "pipe"], env: { ...process.env, ...env } });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    let timedOut = false;
    child.stdout.on("data", (chunk: Buffer) => out.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => err.push(chunk));
    child.on("error", reject);
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      resolve({
        code,
        signal,
        stdout: Buffer.concat(out).toString("utf8"),
        stderr: Buffer.concat(err).toString("utf8"),
        timedOut,
      });
    });
    child.stdin.end(stdin);
  });
}

function parseJsonl(text: string): { records: unknown[]; warnings: string[] } {
  const records: unknown[] = [];
  const warnings: string[] = [];
  for (const line of text.split("\n")) {
    if (line.trim().length === 0) continue;
    try {
      records.push(JSON.parse(line));
    } catch {
      warnings.push(`Unreadable event line: ${line.slice(0, 120)}`);
    }
  }
  return { records, warnings };
}

describe("fake provider CLIs", () => {
  beforeAll(() => {
    for (const shim of [CLAUDE, CODEX, GEMINI]) chmodSync(shim, 0o755);
  });

  it("installs every shim as an executable Node script", () => {
    for (const shim of [CLAUDE, CODEX, GEMINI]) {
      expect(statSync(shim).mode & 0o111).not.toBe(0);
      expect(readFileSync(shim, "utf8").split("\n")[0]).toBe("#!/usr/bin/env node");
    }
  });

  describe("claude shim", () => {
    it("prints a JSON result for -p --output-format json and reads the stdin prompt", async () => {
      const result = await runWithStdin(CLAUDE, ["-p", "--output-format", "json"], "Summarize the repo");

      expect(result.code).toBe(0);
      expect(result.stderr).toContain("[claude]");
      const parsed = JSON.parse(result.stdout) as { type: string; is_error: boolean; result: string };
      expect(parsed.type).toBe("result");
      expect(parsed.is_error).toBe(false);
      expect(parsed.result).toBe("echo:Summarize the repo");
    });

    it("reports an authentication failure with exit code 2 and a useful stderr", async () => {
      const result = await runWithStdin(CLAUDE, ["-p", "--output-format", "json"], "", { SHIM_MODE: "fail" });

      expect(result.code).toBe(2);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("authentication required");
    });
  });

  describe("codex shim", () => {
    it("streams JSONL events and a final result", async () => {
      const result = await runWithStdin(CODEX, [], "do the work");
      const { records, warnings } = parseJsonl(result.stdout);
      const types = records.map((record) => (record as { type: string }).type);

      expect(result.code).toBe(0);
      expect(warnings).toEqual([]);
      expect(types).toEqual(["thread.started", "item.completed", "turn.completed", "result"]);
      expect(types.at(-1)).toBe("result");
    });

    it("surfaces malformed JSON as warnings without throwing", async () => {
      const result = await runWithStdin(CODEX, [], "", { SHIM_MODE: "malformed" });
      const { records, warnings } = parseJsonl(result.stdout);

      expect(result.code).toBe(0);
      expect(warnings.length).toBeGreaterThanOrEqual(2);
      expect(records.length).toBe(1);
    });
  });

  describe("gemini ACP shim", () => {
    it("handles initialize, session/new, session/prompt and emits a session/update", async () => {
      const requests = [
        { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: 1 } },
        { jsonrpc: "2.0", id: 2, method: "session/new", params: { cwd: "/tmp", mcpServers: [] } },
        {
          jsonrpc: "2.0",
          id: 3,
          method: "session/prompt",
          params: { sessionId: "shim-session-1", prompt: [{ type: "text", text: "hello acp" }] },
        },
      ];
      const result = await runWithStdin(GEMINI, [], requests.map((request) => JSON.stringify(request)).join("\n"));
      const { records, warnings } = parseJsonl(result.stdout);
      const byId = new Map(records.filter((record) => "id" in (record as object)).map((record) => [(record as { id: number }).id, record]));
      const updates = records.filter((record) => (record as { method?: string }).method === "session/update");

      expect(result.code).toBe(0);
      expect(warnings).toEqual([]);
      expect((byId.get(1) as { result: { agentCapabilities: { streaming: boolean } } }).result.agentCapabilities.streaming).toBe(true);
      expect((byId.get(2) as { result: { sessionId: string } }).result.sessionId).toBe("shim-session-1");
      expect(updates).toHaveLength(1);
      const update = updates[0] as { params: { update: { content: { text: string } } } };
      expect(update.params.update.content.text).toBe("echo:hello acp");
      expect((byId.get(3) as { result: { stopReason: string } }).result.stopReason).toBe("end_turn");
    });

    it("returns a JSON-RPC auth error instead of crashing", async () => {
      const initialize = { jsonrpc: "2.0", id: 7, method: "initialize", params: { protocolVersion: 1 } };
      const result = await runWithStdin(GEMINI, [], JSON.stringify(initialize), { SHIM_MODE: "auth-error" });
      const { records } = parseJsonl(result.stdout);
      const response = records[0] as { id: number; error: { code: number; message: string; data: { authMethods: string[] } } };

      expect(result.code).toBe(0);
      expect(response.id).toBe(7);
      expect(response.error.code).toBe(-32000);
      expect(response.error.message).toBe("Authentication required");
      expect(response.error.data.authMethods).toEqual(["oauth"]);
    });
  });
});
