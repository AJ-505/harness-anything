#!/usr/bin/env node
import { writeFileSync } from "node:fs";
import { createInterface } from "node:readline";

const mode = process.env.SHIM_MODE ?? "acp";
let sessionId = "shim-session-1";
if (process.env.SHIM_PID_FILE) writeFileSync(process.env.SHIM_PID_FILE, String(process.pid));

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function reply(id, result) {
  send({ jsonrpc: "2.0", id, result });
}

function fail(id, code, message, data) {
  send({ jsonrpc: "2.0", id, error: { code, message, ...(data === undefined ? {} : { data }) } });
}

function promptText(params) {
  const blocks = Array.isArray(params?.prompt) ? params.prompt : [];
  return blocks
    .map((block) => (typeof block?.text === "string" ? block.text : ""))
    .join("")
    .trim();
}

function handle(message) {
  if (message?.jsonrpc !== "2.0" || typeof message.method !== "string") {
    fail(message?.id ?? null, -32600, "Invalid Request");
    return;
  }

  if (message.method === "initialize") {
    if (mode === "auth-error") {
      fail(message.id, -32000, "Authentication required", { authMethods: ["oauth"] });
      return;
    }
    reply(message.id, {
      protocolVersion: 1,
      agentCapabilities: { streaming: true },
      authMethods: [],
    });
    return;
  }

  if (message.method === "session/new") {
    sessionId = "shim-session-1";
    reply(message.id, { sessionId });
    return;
  }

  if (message.method === "session/prompt") {
    const text = promptText(message.params);
    send({
      jsonrpc: "2.0",
      method: "session/update",
      params: {
        sessionId: message.params?.sessionId ?? sessionId,
        update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: `echo:${text}` } },
      },
    });
    reply(message.id, { stopReason: "end_turn" });
    return;
  }

  fail(message.id, -32601, `Method not found: ${message.method}`);
}

const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
lines.on("line", (line) => {
  if (line.trim().length === 0) return;
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    fail(null, -32700, "Parse error");
    return;
  }
  handle(message);
});
lines.on("close", () => {
  process.exitCode = 0;
});
process.stderr.write("gemini: ACP shim ready\n");
