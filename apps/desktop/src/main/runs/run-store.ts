import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import type { ArtifactRef, GateView, RunDetail, RunStatus, RunSummary, SeatView, Stage, Verification } from "../../shared/types";
import { isRunId } from "../../shared/validation";
import { resolveInside } from "./path-guard";
import { tailEvents } from "./tailer";

const EMPTY_VERIFICATION: Verification = { tests: "not recorded", typecheck: "not recorded", reviewVerdict: "not recorded" };

function checkState(x: unknown): Verification["tests"] {
  return x === "passed" || x === "failed" ? x : "not recorded";
}

function statusRank(s: RunStatus): number {
  return s === "awaiting_approval" ? 0 : s === "running" ? 1 : s === "failed" ? 2 : 3;
}

async function readJson(file: string): Promise<Record<string, unknown> | null> {
  try {
    const raw = await readFile(file, "utf8");
    const value: unknown = JSON.parse(raw);
    return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

async function exists(file: string): Promise<boolean> {
  try {
    await stat(file);
    return true;
  } catch {
    return false;
  }
}

function stringValue(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function numberValue(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function statusFromReport(report: Record<string, unknown> | null): RunStatus | null {
  if (!report) return null;
  const status = stringValue(report.status);
  if (status === "completed" || status === "failed" || status === "cancelled") return status;
  return null;
}

function seatsFrom(value: unknown): SeatView[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (typeof item !== "object" || item === null) return [];
    const seat = item as Record<string, unknown>;
    if (typeof seat.role !== "string" || typeof seat.provider !== "string") return [];
    return [{ role: seat.role, provider: seat.provider as SeatView["provider"], model: typeof seat.model === "string" ? seat.model : null }];
  });
}

function verificationFrom(value: unknown): Verification {
  if (typeof value !== "object" || value === null) return EMPTY_VERIFICATION;
  const v = value as Record<string, unknown>;
  return { tests: checkState(v.tests), typecheck: checkState(v.typecheck), reviewVerdict: stringValue(v.reviewVerdict, "not recorded") };
}

function stageFrom(value: unknown): Stage {
  const stage = stringValue(value);
  if (stage === "intake" || stage === "lock" || stage === "research" || stage === "spec" || stage === "gate" || stage === "build" || stage === "verify" || stage === "done") return stage;
  return "intake";
}

function titleFrom(report: Record<string, unknown> | null, prd: string | null, id: string): string {
  if (report && typeof report.title === "string" && report.title.trim()) return report.title.trim();
  if (prd) {
    const match = prd.match(/^#\s+(.+)$/m);
    if (match?.[1]) return match[1].trim();
  }
  return id;
}

export function deriveStatus(input: {
  report: Record<string, unknown> | null;
  gate: Record<string, unknown> | null;
  progress: Record<string, unknown> | null;
  lastEventAt: string | null;
  now: number;
  staleMs?: number;
}): { status: RunStatus; stage: Stage; source: "engine" | "derived by the app" } {
  const reportStatus = statusFromReport(input.report);
  if (reportStatus) {
    const stage = stageFrom(input.report?.stage ?? input.progress?.stage ?? "done");
    return { status: reportStatus, stage, source: "engine" };
  }
  if (input.gate) return { status: "awaiting_approval", stage: "gate", source: "derived by the app" };
  if (input.progress) {
    const stage = stageFrom(input.progress.stage);
    const staleMs = input.staleMs ?? 600_000;
    if (input.lastEventAt) {
      const age = input.now - Date.parse(input.lastEventAt);
      if (Number.isFinite(age) && age > staleMs) return { status: "stale", stage, source: "derived by the app" };
    }
    return { status: "running", stage, source: "derived by the app" };
  }
  return { status: "unknown", stage: "intake", source: "derived by the app" };
}

async function scanOne(repoDir: string, stateDir: string, id: string, now: number): Promise<RunSummary | null> {
  const report = await readJson(join(stateDir, "report.json"));
  const gate = await readJson(join(stateDir, "gate.json"));
  const progress = await readJson(join(stateDir, "progress.json"));
  const eventsFile = join(stateDir, "events.jsonl");
  const batch = await tailEvents(eventsFile, 0).catch(() => null);
  const events = batch?.events ?? [];
  const lastEventAt = events.length > 0 ? (events[events.length - 1]?.at ?? null) : null;
  const startedAt = events.length > 0 ? (events[0]?.at ?? null) : null;
  const derived = deriveStatus({ report, gate, progress, lastEventAt, now });
  const prdPath = join(repoDir, "runs", id, "baby-prd.md");
  const prd = await readFile(prdPath, "utf8").catch(() => null);
  const seats = seatsFrom(progress?.seats ?? report?.seats);
  const verification = verificationFrom(report?.verification);
  const status = derived.status;
  return {
    id,
    repoDir,
    title: titleFrom(report, prd, id),
    status,
    stage: derived.stage,
    startedAt,
    lastEventAt,
    eventCount: events.length,
    seats,
    verification,
    needsAttention: status === "awaiting_approval" || status === "failed",
    statusSource: derived.source,
    branch: stringValue(report?.branch) || undefined,
    costUsd: numberValue(report?.costUsd) || undefined,
    tokens: numberValue(report?.tokens) || undefined,
  };
}

export async function scanRuns(repoDir: string): Promise<RunSummary[]> {
  const now = Date.now();
  const roots = [join(repoDir, ".osa", "runs"), join(repoDir, "runs")];
  const candidates = new Map<string, string>();
  const entriesByRoot = await Promise.all(roots.map((root) => readdir(root).catch(() => [] as string[])));
  entriesByRoot.forEach((entries, index) => {
    const root = roots[index];
    if (!root) return;
    for (const id of entries) {
      if (isRunId(id) && !candidates.has(id)) candidates.set(id, join(root, id));
    }
  });
  const runs = await Promise.all(
    [...candidates.entries()].map(async ([id, stateDir]) => {
      if (!(await exists(stateDir))) return null;
      return scanOne(repoDir, stateDir, id, now).catch(() => null);
    }),
  );
  return runs
    .filter((run): run is RunSummary => run !== null)
    .toSorted((a, b) => {
      const byRank = statusRank(a.status) - statusRank(b.status);
      if (byRank !== 0) return byRank;
      return (b.lastEventAt ?? "").localeCompare(a.lastEventAt ?? "");
    });
}

export async function loadRun(repoDir: string, id: string): Promise<RunDetail> {
  if (!isRunId(id)) throw new Error("Invalid run id");
  const stateDir = join(repoDir, ".osa", "runs", id);
  const run = await scanOne(repoDir, stateDir, id, Date.now());
  if (!run) throw new Error("Run not found");
  const events = (await tailEvents(join(stateDir, "events.jsonl"), 0)).events.slice(-5000);
  const gateRaw = await readJson(join(stateDir, "gate.json"));
  const gate = gateRaw ? (gateRaw as unknown as GateView) : null;
  const candidate = [
    ["runs", id, "baby-prd.md", "Plan", "markdown"],
    ["runs", id, "research", "report.md", "Research", "markdown"],
    ["runs", id, "spec", "PHASE_1_SPEC.md", "Spec", "markdown"],
  ] as const;
  const artifacts = (
    await Promise.all(
      candidate.map(async (parts): Promise<ArtifactRef | null> => {
        const file = join(repoDir, ...parts.slice(0, parts.length - 2));
        try {
          const st = await stat(file);
          return {
            path: parts.slice(0, parts.length - 2).join("/"),
            title: parts[parts.length - 2] ?? "Artifact",
            kind: parts[parts.length - 1] as ArtifactRef["kind"],
            bytes: st.size,
          };
        } catch {
          return null;
        }
      }),
    )
  ).filter((artifact): artifact is ArtifactRef => artifact !== null);
  return { ...run, events, gate, artifacts, warnings: [] };
}

export async function resolveArtifactPath(repoDir: string, runId: string, relPath: string): Promise<string> {
  if (!isRunId(runId)) throw new Error("Invalid run id");
  const roots = [join(repoDir, "runs", runId), join(repoDir, ".osa", "runs", runId)];
  const results = await Promise.all(
    roots.map(async (root): Promise<{ path: string | null; error: unknown }> => {
      try {
        const target = await resolveInside(root, relPath);
        return { path: (await stat(target)).isFile() ? target : null, error: null };
      } catch (error) {
        return { path: null, error };
      }
    }),
  );
  for (const result of results) {
    const message = String(result.error);
    if (result.error && (message.includes("escapes") || message.includes("Invalid path"))) throw result.error;
  }
  const found = results.find((result) => result.path !== null)?.path;
  if (found) return found;
  throw new Error("Artifact not found inside the run folder");
}
