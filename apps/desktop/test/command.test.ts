import { chmodSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { runCommand } from "../src/main/engine/command";

const SHIM_DIR = fileURLToPath(new URL("./shims", import.meta.url));
const CLAUDE = join(SHIM_DIR, "claude.mjs");
const CODEX = join(SHIM_DIR, "codex.mjs");
const PID_DIR = mkdtempSync(join(tmpdir(), "harness-command-shims-"));
let pidCounter = 0;

function nextPidFile(): string {
  pidCounter += 1;
  return join(PID_DIR, `${pidCounter}.pid`);
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForExit(pid: number, timeoutMs = 2_000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (!isAlive(pid)) return true;
    await delay(25);
  }
  return !isAlive(pid);
}

function readPids(): number[] {
  const pids: number[] = [];
  for (const name of readdirSync(PID_DIR)) {
    const value = Number(readFileSync(join(PID_DIR, name), "utf8").trim());
    if (Number.isInteger(value) && value > 0) pids.push(value);
  }
  return pids;
}

function clearPidFiles(): void {
  for (const name of readdirSync(PID_DIR)) rmSync(join(PID_DIR, name), { force: true });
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

describe("runCommand process layer", () => {
  beforeAll(() => {
    for (const shim of [CLAUDE, CODEX]) chmodSync(shim, 0o755);
  });

  afterEach(async () => {
    const survivors: number[] = [];
    for (const pid of readPids()) {
      if (!(await waitForExit(pid))) {
        survivors.push(pid);
        try {
          process.kill(pid, "SIGKILL");
        } catch {
          // already gone
        }
      }
    }
    clearPidFiles();
    if (survivors.length > 0) throw new Error(`timed-out children still alive: ${survivors.join(",")}`);
  });

  afterAll(() => {
    rmSync(PID_DIR, { recursive: true, force: true });
  });

  it("passes argv as an array and never executes shell metacharacters", async () => {
    const pwned = "/tmp/pwned";
    rmSync(pwned, { force: true });
    const prompt = `hello $(touch ${pwned}) ; touch ${pwned} \`touch ${pwned}\` && echo pwned`;

    const result = await runCommand({
      command: CLAUDE,
      args: ["-p", "--output-format", "json", prompt, "second argument with spaces"],
      env: { SHIM_MODE: "argv", SHIM_PID_FILE: nextPidFile() },
    });

    expect(result.code).toBe(0);
    expect(result.spawnError).toBeNull();
    const parsed = JSON.parse(result.stdout) as { argv: string[] };
    expect(parsed.argv).toEqual(["-p", "--output-format", "json", prompt, "second argument with spaces"]);
    expect(existsSync(pwned)).toBe(false);
  });

  it("drains stdout and stderr past the pipe buffer without deadlock", async () => {
    const result = await runCommand({
      command: CLAUDE,
      args: ["-p", "--output-format", "json"],
      env: { SHIM_MODE: "drain", SHIM_PID_FILE: nextPidFile() },
    });

    expect(result.code).toBe(0);
    expect(result.timedOut).toBe(false);
    expect(result.stdout).toContain("stdout line 599");
    expect(result.stderr).toContain("stderr line 599");
    expect(result.stderr).toMatch(/PID:\d+/);
    const lastLine = result.stdout.trimEnd().split("\n").at(-1);
    const final = JSON.parse(lastLine ?? "{}") as { type: string };
    expect(final.type).toBe("result");
  });

  it("reports a non-zero exit with its code and stderr", async () => {
    const result = await runCommand({
      command: CLAUDE,
      args: ["-p", "--output-format", "json"],
      env: { SHIM_MODE: "fail", SHIM_PID_FILE: nextPidFile() },
    });

    expect(result.code).toBe(2);
    expect(result.timedOut).toBe(false);
    expect(result.spawnError).toBeNull();
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("authentication required");
  });

  it(
    "kills a child that ignores SIGTERM and reports timedOut",
    async () => {
      const pidFile = nextPidFile();
      const started = Date.now();
      const result = await runCommand({
        command: CODEX,
        args: [],
        env: { SHIM_MODE: "hang", SHIM_PID_FILE: pidFile },
        timeoutMs: 1_000,
      });
      const elapsed = Date.now() - started;

      expect(result.timedOut).toBe(true);
      expect(result.code).toBeNull();
      expect(result.spawnError).toBeNull();
      expect(elapsed).toBeGreaterThanOrEqual(2_900);
      expect(result.stderr).toContain("SIGTERM received, ignoring");

      const pid = Number(readFileSync(pidFile, "utf8").trim());
      expect(pid).toBeGreaterThan(0);
      expect(await waitForExit(pid)).toBe(true);
    },
    15_000,
  );

  it("reports malformed JSON as a warning and does not throw", async () => {
    const result = await runCommand({
      command: CODEX,
      args: [],
      env: { SHIM_MODE: "malformed", SHIM_PID_FILE: nextPidFile() },
    });

    expect(result.code).toBe(0);
    const { records, warnings } = parseJsonl(result.stdout);
    expect(records).toHaveLength(1);
    expect(warnings.length).toBeGreaterThanOrEqual(2);
    expect(warnings[0]).toContain("Unreadable event line");
  });

  it("truncates output at the byte cap and marks it", async () => {
    const maxBytes = 1_000;
    const result = await runCommand({
      command: CLAUDE,
      args: [],
      env: { SHIM_MODE: "unicode", SHIM_PID_FILE: nextPidFile() },
      maxBytes,
    });

    expect(result.code).toBe(0);
    expect(result.stdout).toContain("[output truncated]");
    expect(Buffer.byteLength(result.stdout, "utf8")).toBeLessThanOrEqual(maxBytes + 64);
  });

  it("reports a spawn failure instead of throwing", async () => {
    const result = await runCommand({ command: join(SHIM_DIR, "does-not-exist"), args: [] });

    expect(result.code).toBeNull();
    expect(result.timedOut).toBe(false);
    expect(result.spawnError).toContain("ENOENT");
    expect(result.stdout).toBe("");
  });
});
