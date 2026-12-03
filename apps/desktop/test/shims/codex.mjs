#!/usr/bin/env node

import { writeFileSync } from "node:fs";

const mode = process.env.SHIM_MODE ?? "events";
const emittedAt = new Date().toISOString();
if (process.env.SHIM_PID_FILE) writeFileSync(process.env.SHIM_PID_FILE, String(process.pid));

async function drainStdin() {
  for await (const _chunk of process.stdin) {
    void _chunk;
  }
}

function writeEvent(event) {
  process.stdout.write(`${JSON.stringify(event)}\n`);
}

if (mode === "hang") {
  writeEvent({ type: "thread.started", thread_id: "shim-thread-hang" });
  process.stderr.write(`PID:${process.pid} ready\n`);
  process.on("SIGTERM", () => {
    process.stderr.write("SIGTERM received, ignoring\n");
  });
  setInterval(() => {}, 1_000);
  await drainStdin();
} else if (mode === "malformed") {
  process.stdout.write('{"type":"thread.started","thread_id":\n');
  process.stdout.write("this is not json\n");
  process.stdout.write('{"type":"item.completed","item":{"type":"agent_message","text":"partial"}}\n');
  process.stderr.write("codex: emitted malformed events\n");
  process.exitCode = 0;
} else {
  await drainStdin();
  writeEvent({ type: "thread.started", thread_id: "shim-thread-1" });
  writeEvent({
    type: "item.completed",
    item: { type: "agent_message", text: "shim reply" },
    at: emittedAt,
  });
  writeEvent({ type: "turn.completed", usage: { input_tokens: 12, output_tokens: 3 } });
  process.stdout.write(
    `${JSON.stringify({ type: "result", subtype: "success", result: "shim reply", session_id: "shim-codex-1" })}\n`,
  );
  process.stderr.write("codex: shim completed\n");
  process.exitCode = 0;
}
