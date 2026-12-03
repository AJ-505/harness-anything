import { access, constants as fsConstants } from "node:fs/promises";
import { accessSync, constants } from "node:fs";
import { delimiter, join } from "node:path";
import { runCommand } from "./command";

export interface EngineInfo {
  found: boolean;
  node: string | null;
  entry: string | null;
  version: string | null;
  reason: string;
}

export function findOnPath(name: string, pathValue = process.env.PATH ?? ""): string | null {
  const extensions = process.platform === "win32" ? [".exe", ".cmd", ".bat", ""] : [""];
  for (const dir of pathValue.split(delimiter)) {
    if (!dir) continue;
    for (const ext of extensions) {
      const candidate = join(dir, `${name}${ext}`);
      try {
        // Access is synchronous here only to keep discovery deterministic.
        // It reads metadata; it does not run the candidate.
        accessSync(candidate, constants.X_OK);
        return candidate;
      } catch {
        // try the next candidate
      }
    }
  }
  return null;
}

async function readable(path: string): Promise<boolean> {
  try {
    await access(path, fsConstants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export async function discoverEngine(configuredPath: string | null): Promise<EngineInfo> {
  const node = findOnPath("node") ?? process.execPath;
  const candidates: string[] = [];
  if (configuredPath) candidates.push(configuredPath);
  const harnessify = findOnPath("harnessify");
  const osa = findOnPath("osa");
  if (harnessify) candidates.push(harnessify);
  if (osa) candidates.push(osa);

  for (const candidate of candidates) {
    if (candidate.endsWith(".cmd") || candidate.endsWith(".bat")) continue;
    if (!(await readable(candidate))) continue;
    const version = await runCommand({ command: node, args: [candidate, "--version"], timeoutMs: 10_000, maxBytes: 64_000 });
    if (version.code === 0) {
      return {
        found: true,
        node,
        entry: candidate,
        version: version.stdout.trim() || version.stderr.trim() || "unknown",
        reason: "Engine found",
      };
    }
    return {
      found: false,
      node,
      entry: candidate,
      version: null,
      reason: `Engine exited ${String(version.code)}: ${(version.stderr || version.stdout).slice(0, 300)}`,
    };
  }

  return {
    found: false,
    node,
    entry: null,
    version: null,
    reason: "No harnessify or osa CLI found on PATH. The app runs in demo mode.",
  };
}

export function engineNodeArgs(entry: string, args: string[]): { command: string; args: string[] } {
  return { command: findOnPath("node") ?? process.execPath, args: [entry, ...args] };
}

export async function readEngineVersion(entry: string): Promise<string | null> {
  const result = await runCommand({ command: findOnPath("node") ?? process.execPath, args: [entry, "version", "--json"], timeoutMs: 10_000 });
  if (result.code !== 0) return null;
  try {
    const value: unknown = JSON.parse(result.stdout);
    if (typeof value === "object" && value !== null) {
      const engine = (value as Record<string, unknown>).engine;
      if (typeof engine === "string") return engine;
    }
  } catch {
    // fall through to text
  }
  return result.stdout.trim() || null;
}
