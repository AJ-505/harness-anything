import type { ApproveRequest, EngineEvent, GateView, Settings, StartRunRequest } from "./types";

const RUN_ID = /^[A-Za-z0-9_-]{1,100}$/;
const COMMIT = /^[0-9a-f]{7,64}$/;
const PROVIDER_IDS = new Set([
  "claude-code",
  "codex-cli",
  "gemini-cli",
  "antigravity-cli",
  "copilot-cli",
  "opencode-cli",
  "kiro-cli",
  "cursor-cli",
]);

export function isRunId(value: unknown): value is string {
  return typeof value === "string" && RUN_ID.test(value);
}

export function isCommitRef(value: unknown): value is string {
  return typeof value === "string" && COMMIT.test(value);
}

export function isProviderId(value: unknown): value is string {
  return typeof value === "string" && PROVIDER_IDS.has(value);
}

export function isSafeRelativePath(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > 1024) return false;
  if (value.includes("\0")) return false;
  if (value.startsWith("/") || value.startsWith("\\")) return false;
  if (/^[A-Za-z]:/.test(value)) return false;
  const parts = value.split(/[\\/]+/);
  return parts.every((part) => part !== "" && part !== "." && part !== "..");
}

export function parseEngineEvent(line: string): EngineEvent | null {
  if (line.trim().length === 0) return null;
  try {
    const value: unknown = JSON.parse(line);
    if (typeof value !== "object" || value === null) return null;
    const record = value as Record<string, unknown>;
    if (typeof record.event !== "string" || record.event.length === 0) return null;
    if (typeof record.at !== "string" || record.at.length === 0) return null;
    if (typeof record.run_id !== "string" || !isRunId(record.run_id)) return null;
    const data = typeof record.data === "object" && record.data !== null ? (record.data as Record<string, unknown>) : {};
    const schema = typeof record.schema_version === "number" ? record.schema_version : 1;
    return { schema_version: schema, at: record.at, run_id: record.run_id, event: record.event, data };
  } catch {
    return null;
  }
}

export function validateStartRequest(value: unknown): StartRunRequest {
  if (typeof value !== "object" || value === null) throw new Error("Invalid start request");
  const v = value as Record<string, unknown>;
  if (typeof v.repoDir !== "string" || v.repoDir.length === 0) throw new Error("repoDir is required");
  if (typeof v.prompt !== "string" || v.prompt.trim().length === 0) throw new Error("prompt is required");
  if (v.prompt.length > 40_000) throw new Error("prompt is too long");
  if (v.prompt.trimStart().startsWith("-")) throw new Error("prompt cannot start with a flag");
  if (/^(watch|status|resume|cancel)\b/i.test(v.prompt.trim())) throw new Error("prompt cannot start with a reserved command");
  if (!Array.isArray(v.files) || v.files.length > 20 || !v.files.every((f) => typeof f === "string" && !f.startsWith("-"))) {
    throw new Error("files must be a list of up to 20 paths without leading dashes");
  }
  if (v.level !== "light" && v.level !== "full") throw new Error("level must be light or full");
  if (v.policy !== "read" && v.policy !== "workspace" && v.policy !== "trusted") throw new Error("invalid policy");
  if (typeof v.budgetUsd !== "number" || !Number.isFinite(v.budgetUsd) || v.budgetUsd <= 0 || v.budgetUsd > 10_000) {
    throw new Error("budgetUsd must be between 0 and 10000");
  }
  return {
    repoDir: v.repoDir,
    prompt: v.prompt,
    files: v.files,
    level: v.level,
    policy: v.policy,
    budgetUsd: v.budgetUsd,
    unattended: v.unattended === true,
  };
}

function nullablePath(x: unknown, name: string): string | null {
  if (x === null || x === undefined) return null;
  if (typeof x !== "string" || x.length === 0 || x.length > 4096) throw new Error(`${name} must be a path or null`);
  return x;
}

export function validateSettings(value: unknown): Settings {
  if (typeof value !== "object" || value === null) throw new Error("Invalid settings");
  const v = value as Record<string, unknown>;
  if (v.theme !== "dark" && v.theme !== "light" && v.theme !== "system") throw new Error("Invalid theme");
  return {
    enginePath: nullablePath(v.enginePath, "enginePath"),
    lastFolder: nullablePath(v.lastFolder, "lastFolder"),
    theme: v.theme,
    notifications: v.notifications === true,
    updateCheck: v.updateCheck === true,
    telemetry: false,
  };
}

export function validateApproveRequest(value: unknown): ApproveRequest {
  if (typeof value !== "object" || value === null) throw new Error("Invalid approve request");
  const v = value as Record<string, unknown>;
  if (!isRunId(v.runId)) throw new Error("invalid runId");
  if (typeof v.specSha256 !== "string" || !/^[0-9a-f]{64}$/.test(v.specSha256)) throw new Error("invalid spec hash");
  if (v.decision !== "approve" && v.decision !== "reject" && v.decision !== "changes") throw new Error("invalid decision");
  if (!Array.isArray(v.accepted) || !v.accepted.every((n) => Number.isInteger(n) && (n as number) > 0)) {
    throw new Error("accepted must be positive integers");
  }
  if (!Array.isArray(v.corrected)) throw new Error("corrected must be a list");
  const corrected = v.corrected.map((item) => {
    if (typeof item !== "object" || item === null) throw new Error("invalid correction");
    const c = item as Record<string, unknown>;
    if (!Number.isInteger(c.index) || (c.index as number) < 1) throw new Error("invalid correction index");
    if (typeof c.text !== "string" || c.text.trim().length === 0) throw new Error("invalid correction text");
    return { index: c.index as number, text: c.text };
  });
  return {
    runId: v.runId,
    specSha256: v.specSha256,
    decision: v.decision,
    accepted: v.accepted as number[],
    corrected,
    note: typeof v.note === "string" ? v.note.slice(0, 4000) : undefined,
  };
}

export function validateGateView(value: GateView): GateView {
  if (!isRunId(value.runId)) throw new Error("invalid gate run");
  if (!/^[0-9a-f]{64}$/.test(value.specSha256)) throw new Error("invalid gate hash");
  return value;
}
