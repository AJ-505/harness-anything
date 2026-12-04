import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deriveStatus, loadRun, scanRuns } from "../src/main/runs/run-store";

const NOW = Date.parse("2026-01-01T12:00:00.000Z");
const recent = new Date(NOW - 5_000).toISOString();

const gated = { runId: "run-1", specSha256: "a".repeat(64) };
const progressing = { stage: "build" };

const derive = (overrides: Partial<Parameters<typeof deriveStatus>[0]> = {}) =>
  deriveStatus({ report: null, gate: null, progress: null, lastEventAt: null, now: NOW, ...overrides });

describe("deriveStatus", () => {
  it("reports a completed run from the report", () => {
    expect(derive({ report: { status: "completed" } })).toEqual({ status: "completed", stage: "done", source: "engine" });
  });

  it("reports a failed run from the report", () => {
    expect(derive({ report: { status: "failed" } })).toEqual({ status: "failed", stage: "done", source: "engine" });
  });

  it("keeps the stage recorded by a terminal report", () => {
    expect(derive({ report: { status: "failed", stage: "verify" } })).toEqual({
      status: "failed",
      stage: "verify",
      source: "engine",
    });
  });

  it("reports a cancelled run from the report", () => {
    expect(derive({ report: { status: "cancelled" } })).toEqual({ status: "cancelled", stage: "done", source: "engine" });
  });

  it("lets a terminal report win over a gate and progress", () => {
    const result = derive({ report: { status: "completed" }, gate: gated, progress: progressing, lastEventAt: recent });
    expect(result.status).toBe("completed");
  });

  it("derives awaiting_approval while a gate is present", () => {
    expect(derive({ gate: gated, progress: progressing, lastEventAt: recent })).toEqual({
      status: "awaiting_approval",
      stage: "gate",
      source: "derived by the app",
    });
  });

  it("derives running with the reported stage when progress is fresh", () => {
    expect(derive({ progress: progressing, lastEventAt: recent })).toEqual({
      status: "running",
      stage: "build",
      source: "derived by the app",
    });
  });

  it("marks a run stale after 10 minutes without events", () => {
    const lastEventAt = new Date(NOW - 600_001).toISOString();
    expect(derive({ progress: progressing, lastEventAt })).toEqual({
      status: "stale",
      stage: "build",
      source: "derived by the app",
    });
  });

  it("does not mark a run stale at exactly 10 minutes", () => {
    const lastEventAt = new Date(NOW - 600_000).toISOString();
    expect(derive({ progress: progressing, lastEventAt }).status).toBe("running");
  });

  it("keeps running when progress exists without an event timestamp", () => {
    expect(derive({ progress: progressing }).status).toBe("running");
  });

  it("keeps running when the event timestamp cannot be parsed", () => {
    expect(derive({ progress: progressing, lastEventAt: "not-a-date" }).status).toBe("running");
  });

  it("falls back to intake for an unknown stage", () => {
    expect(derive({ progress: { stage: "teleport" }, lastEventAt: recent })).toEqual({
      status: "running",
      stage: "intake",
      source: "derived by the app",
    });
  });

  it("ignores an unrecognised report status and uses the gate", () => {
    expect(derive({ report: { status: "bogus" }, gate: gated }).status).toBe("awaiting_approval");
  });

  it("returns unknown when nothing is known", () => {
    expect(derive()).toEqual({ status: "unknown", stage: "intake", source: "derived by the app" });
  });
});

let repoDir: string;

const event = (runId: string, at: string, name: string, data: Record<string, unknown> = {}): string =>
  JSON.stringify({ schema_version: 1, at, run_id: runId, event: name, data });

beforeAll(async () => {
  repoDir = await mkdtemp(join(tmpdir(), "runs-fixture-"));
  const state = join(repoDir, ".osa", "runs");
  const human = join(repoDir, "runs");

  await mkdir(join(state, "run-awaiting"), { recursive: true });
  await writeFile(
    join(state, "run-awaiting", "events.jsonl"),
    `${event("run-awaiting", "2999-01-02T00:00:00.000Z", "gate.ready")}\n`,
  );
  await writeFile(
    join(state, "run-awaiting", "gate.json"),
    JSON.stringify({ runId: "run-awaiting", specSha256: "a".repeat(64), policy: "workspace" }),
  );
  await writeFile(
    join(state, "run-awaiting", "progress.json"),
    JSON.stringify({
      stage: "gate",
      seats: [
        { role: "spec", provider: "codex-cli", model: "gpt-5" },
        { role: "plan", provider: "claude-code" },
      ],
    }),
  );
  await mkdir(join(human, "run-awaiting"), { recursive: true });
  await writeFile(join(human, "run-awaiting", "baby-prd.md"), "# Awaiting Run Title\n");

  await mkdir(join(state, "run-running"), { recursive: true });
  await writeFile(
    join(state, "run-running", "events.jsonl"),
    `${event("run-running", "2999-01-01T00:00:00.000Z", "run.started")}\n${event("run-running", "2999-01-03T00:00:00.000Z", "build.started")}\n`,
  );
  await writeFile(
    join(state, "run-running", "progress.json"),
    JSON.stringify({ stage: "build", seats: [{ role: "build", provider: "opencode-cli", model: "glm-5.3" }] }),
  );

  await mkdir(join(state, "run-failed"), { recursive: true });
  await writeFile(join(state, "run-failed", "events.jsonl"), `${event("run-failed", "2999-01-01T00:00:00.000Z", "run.failed")}\n`);
  await writeFile(
    join(state, "run-failed", "report.json"),
    JSON.stringify({
      status: "failed",
      title: "Broken build",
      branch: "feat/broken",
      costUsd: 1.25,
      tokens: 1234,
      verification: { tests: "failed", typecheck: "passed", reviewVerdict: "rejected" },
      seats: [{ role: "build", provider: "claude-code", model: "opus" }],
    }),
  );

  await mkdir(join(state, "run-completed"), { recursive: true });
  await writeFile(join(state, "run-completed", "events.jsonl"), `${event("run-completed", "2999-01-01T00:00:00.000Z", "run.finished")}\n`);
  await writeFile(
    join(state, "run-completed", "report.json"),
    JSON.stringify({
      status: "completed",
      title: "Finished work",
      verification: { tests: "passed", typecheck: "passed", reviewVerdict: "not recorded" },
    }),
  );
});

afterAll(async () => {
  await rm(repoDir, { recursive: true, force: true });
});

describe("scanRuns", () => {
  it("returns every run in attention order", async () => {
    const runs = await scanRuns(repoDir);
    expect(runs.map((run) => run.id)).toEqual(["run-awaiting", "run-running", "run-failed", "run-completed"]);
  });

  it("summarises a gated run from gate, progress and the plan title", async () => {
    const runs = await scanRuns(repoDir);
    const run = runs.find((entry) => entry.id === "run-awaiting");
    expect(run).toMatchObject({
      status: "awaiting_approval",
      stage: "gate",
      statusSource: "derived by the app",
      needsAttention: true,
      title: "Awaiting Run Title",
      startedAt: "2999-01-02T00:00:00.000Z",
      lastEventAt: "2999-01-02T00:00:00.000Z",
      eventCount: 1,
      verification: { tests: "not recorded", typecheck: "not recorded", reviewVerdict: "not recorded" },
    });
    expect(run?.seats).toEqual([
      { role: "spec", provider: "codex-cli", model: "gpt-5" },
      { role: "plan", provider: "claude-code", model: null },
    ]);
    expect(run?.branch).toBeUndefined();
    expect(run?.costUsd).toBeUndefined();
  });

  it("summarises a running run from progress", async () => {
    const runs = await scanRuns(repoDir);
    const run = runs.find((entry) => entry.id === "run-running");
    expect(run).toMatchObject({
      status: "running",
      stage: "build",
      statusSource: "derived by the app",
      needsAttention: false,
      title: "run-running",
      eventCount: 2,
      startedAt: "2999-01-01T00:00:00.000Z",
      lastEventAt: "2999-01-03T00:00:00.000Z",
    });
    expect(run?.seats).toEqual([{ role: "build", provider: "opencode-cli", model: "glm-5.3" }]);
  });

  it("summarises a failed run with report metadata", async () => {
    const runs = await scanRuns(repoDir);
    const run = runs.find((entry) => entry.id === "run-failed");
    expect(run).toMatchObject({
      status: "failed",
      stage: "done",
      statusSource: "engine",
      needsAttention: true,
      title: "Broken build",
      branch: "feat/broken",
      costUsd: 1.25,
      tokens: 1234,
      eventCount: 1,
      verification: { tests: "failed", typecheck: "passed", reviewVerdict: "rejected" },
    });
    expect(run?.seats).toEqual([{ role: "build", provider: "claude-code", model: "opus" }]);
  });

  it("summarises a completed run", async () => {
    const runs = await scanRuns(repoDir);
    const run = runs.find((entry) => entry.id === "run-completed");
    expect(run).toMatchObject({
      status: "completed",
      stage: "done",
      statusSource: "engine",
      needsAttention: false,
      title: "Finished work",
      verification: { tests: "passed", typecheck: "passed", reviewVerdict: "not recorded" },
    });
  });

  it("returns an empty list for a repo without runs", async () => {
    const empty = await mkdtemp(join(tmpdir(), "no-runs-"));
    try {
      await expect(scanRuns(empty)).resolves.toEqual([]);
    } finally {
      await rm(empty, { recursive: true, force: true });
    }
  });
});

describe("loadRun", () => {
  it("loads events, gate and the plan artifact", async () => {
    const run = await loadRun(repoDir, "run-awaiting");
    expect(run.id).toBe("run-awaiting");
    expect(run.gate?.runId).toBe("run-awaiting");
    expect(run.gate?.policy).toBe("workspace");
    expect(run.events).toHaveLength(1);
    expect(run.events[0]?.event).toBe("gate.ready");
    expect(run.warnings).toEqual([]);
    const plan = run.artifacts.find((artifact) => artifact.title === "Plan");
    expect(plan).toEqual({
      path: "runs/run-awaiting/baby-prd.md",
      title: "Plan",
      kind: "markdown",
      bytes: expect.any(Number),
    });
    expect(plan?.bytes).toBeGreaterThan(0);
  });

  it("returns no gate for a run without a gate file", async () => {
    const run = await loadRun(repoDir, "run-completed");
    expect(run.gate).toBeNull();
    expect(run.artifacts).toEqual([]);
    expect(run.events).toHaveLength(1);
  });

  it("rejects an invalid run id", async () => {
    await expect(loadRun(repoDir, "../escape")).rejects.toThrow("Invalid run id");
  });
});
