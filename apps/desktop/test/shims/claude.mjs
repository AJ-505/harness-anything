#!/usr/bin/env node
import { writeFileSync } from "node:fs";

const mode = process.env.SHIM_MODE ?? "json";
const argv = process.argv.slice(2);
if (process.env.SHIM_PID_FILE) writeFileSync(process.env.SHIM_PID_FILE, String(process.pid));

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

const stdin = await readStdin();
const prompt = stdin.trim() || argv.filter((arg) => !arg.startsWith("-") && arg !== "json").join(" ").trim();

if (mode === "fail") {
  process.stderr.write(`[claude] Error: authentication required. Run \`claude login\` and retry. PID:${process.pid}\n`);
  process.exitCode = 2;
} else if (mode === "argv") {
  process.stdout.write(`${JSON.stringify({ argv, stdin, cwd: process.cwd() })}\n`);
  process.stderr.write(`[claude] argv shim saw ${argv.length} arguments PID:${process.pid}\n`);
  process.exitCode = 0;
} else if (mode === "drain") {
  for (let i = 0; i < 600; i += 1) {
    process.stdout.write(`stdout line ${i} ${"x".repeat(120)}\n`);
    process.stderr.write(`stderr line ${i} ${"y".repeat(120)}\n`);
  }
  process.stdout.write(
    `${JSON.stringify({ type: "result", subtype: "success", is_error: false, result: prompt.slice(0, 200), session_id: "shim-drain" })}\n`,
  );
  process.stderr.write(`PID:${process.pid}\n`);
  process.exitCode = 0;
} else if (mode === "unicode") {
  process.stdout.write("é".repeat(4000));
  process.exitCode = 0;
} else {
  if (!argv.includes("-p") || !argv.includes("--output-format")) {
    process.stderr.write("[claude] Error: expected -p --output-format json\n");
    process.exitCode = 1;
  } else {
    process.stdout.write(
      `${JSON.stringify({
        type: "result",
        subtype: "success",
        is_error: false,
        result: `echo:${prompt.slice(0, 200)}`,
        session_id: "shim-claude-1",
        num_turns: 1,
      })}\n`,
    );
    process.stderr.write(`[claude] note: shim executed PID:${process.pid}\n`);
    process.exitCode = 0;
  }
}
