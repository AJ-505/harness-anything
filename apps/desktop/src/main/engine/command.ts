import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";

export interface CommandOptions {
  command: string;
  args: string[];
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  maxBytes?: number;
  stdin?: string;
}

export interface CommandResult {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  spawnError: string | null;
}

const DEFAULT_MAX = 2 * 1024 * 1024;

function completeUtf8Length(buffer: Buffer, limit: number): number {
  let lead = limit - 1;
  while (lead >= 0) {
    const current = buffer[lead];
    if (current === undefined || (current & 0xc0) !== 0x80) break;
    lead -= 1;
  }
  if (lead < 0) return 0;
  const byte = buffer[lead];
  if (byte === undefined) return limit;
  const width = byte < 0x80 ? 1 : byte >= 0xf0 ? 4 : byte >= 0xe0 ? 3 : byte >= 0xc0 ? 2 : 1;
  return lead + width > limit ? lead : limit;
}

function render(chunks: Buffer[], truncated: boolean): string {
  const only = chunks[0];
  const buffer = chunks.length === 1 && only ? only : Buffer.concat(chunks);
  const usable = truncated ? completeUtf8Length(buffer, buffer.length) : buffer.length;
  const text = buffer.subarray(0, usable).toString("utf8");
  return truncated ? `${text}\n[output truncated]` : text;
}

function append(chunks: Buffer[], used: number, chunk: Buffer, maxBytes: number): { used: number; truncated: boolean } {
  const room = maxBytes - used;
  if (room <= 0) return { used, truncated: true };
  if (chunk.length <= room) {
    chunks.push(chunk);
    return { used: used + chunk.length, truncated: false };
  }
  chunks.push(chunk.subarray(0, room));
  return { used: maxBytes, truncated: true };
}

function minimalEnvironment(extra: NodeJS.ProcessEnv | undefined): NodeJS.ProcessEnv {
  const base: NodeJS.ProcessEnv = {};
  for (const key of ["PATH", "HOME", "TMPDIR", "TEMP", "TMP", "SystemRoot", "ComSpec", "LANG", "LC_ALL", "USERPROFILE"]) {
    const value = process.env[key];
    if (value !== undefined) base[key] = value;
  }
  return { ...base, ...extra };
}

function killTree(child: ChildProcess, signal: NodeJS.Signals): void {
  if (!child.pid) return;
  if (process.platform === "win32") {
    const killer = spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"], { windowsHide: true, stdio: "ignore" });
    killer.on("error", () => child.kill(signal));
    return;
  }
  try {
    process.kill(-child.pid, signal);
  } catch {
    child.kill(signal);
  }
}

/**
 * Spawns a command with an argv array and no shell. Both streams are always
 * drained, output is capped by bytes, and a timeout kills the whole process
 * tree. A result is final only when the process closes and the exit code is
 * known.
 */
export function runCommand(options: CommandOptions): Promise<CommandResult> {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX;
  return new Promise((resolve) => {
    let settled = false;
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let stdoutTruncated = false;
    let stderrTruncated = false;
    let timedOut = false;
    let spawnError: string | null = null;
    let killTimer: ReturnType<typeof setTimeout> | null = null;

    const finish = (code: number | null): void => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (killTimer) clearTimeout(killTimer);
      resolve({ code, stdout: render(stdout, stdoutTruncated), stderr: render(stderr, stderrTruncated), timedOut, spawnError });
    };

    let child;
    try {
      child = spawn(options.command, options.args, {
        cwd: options.cwd,
        env: minimalEnvironment(options.env),
        shell: false,
        windowsHide: true,
        detached: process.platform !== "win32",
        stdio: [options.stdin === undefined ? "ignore" : "pipe", "pipe", "pipe"],
      });
    } catch (error) {
      resolve({ code: null, stdout: "", stderr: "", timedOut: false, spawnError: String(error) });
      return;
    }

    child.stdout?.on("data", (chunk: Buffer) => {
      const next = append(stdout, stdoutBytes, chunk, maxBytes);
      stdoutBytes = next.used;
      stdoutTruncated ||= next.truncated;
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      const next = append(stderr, stderrBytes, chunk, maxBytes);
      stderrBytes = next.used;
      stderrTruncated ||= next.truncated;
    });
    child.on("error", (error) => {
      spawnError = String(error);
      finish(null);
    });
    child.on("close", (code) => {
      finish(code);
    });

    if (options.stdin !== undefined && child.stdin) {
      child.stdin.on("error", () => {
        // The child may exit before reading the prompt. The exit code is the result.
      });
      child.stdin.end(options.stdin);
    }

    const timer =
      options.timeoutMs && options.timeoutMs > 0
        ? setTimeout(() => {
            timedOut = true;
            killTree(child, "SIGTERM");
            killTimer = setTimeout(() => {
              if (!settled) killTree(child, "SIGKILL");
            }, 2_000);
          }, options.timeoutMs)
        : null;
    timer?.unref();
  });
}
