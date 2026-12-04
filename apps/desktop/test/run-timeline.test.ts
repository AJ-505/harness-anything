import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  STAGES,
  buildRunTimeline,
  formatBytes,
  formatDuration,
  formatTokens,
  formatUsd,
  isCancelable,
  parseStage,
  pendingGateOf,
  repoName,
  stageStateOf,
  statusLabelOf,
  type ActivityEntry,
  type RunTimelineRow,
} from "../src/renderer/lib/runTimeline";
import type { EngineEvent, GateView, RunStatus } from "../src/shared/types";

const AT = "2026-12-03T19:00:00.000Z";

function event(name: string, data: Record<string, unknown> = {}, at = AT): EngineEvent {
  return { schema_version: 1, at, run_id: "run-1", event: name, data };
}

function entriesOf(rows: RunTimelineRow[]): ActivityEntry[] {
  return rows.flatMap((row) => (row.kind === "activity" ? row.entries : []));
}

describe("run timeline mapping", () => {
  it("turns the run request into the first user row", () => {
    const rows = buildRunTimeline([event("run_started", { prompt: "Add CSV export" })]);
    expect(rows).toEqual([
      { kind: "user", id: "0", at: AT, text: "Add CSV export" },
    ]);
  });

  it("skips run_started without a prompt", () => {
    expect(buildRunTimeline([event("run_started", {})])).toEqual([]);
  });

  it("maps agent messages to assistant rows and strips terminal escapes", () => {
    const rows = buildRunTimeline([
      event("agent_message", { provider: "codex-cli", text: "\u001b[31mred\u001b[0m done" }),
    ]);
    expect(rows).toEqual([
      { kind: "assistant", id: "0", at: AT, provider: "codex-cli", text: "red done" },
    ]);
  });

  it("falls back to a generic provider name for messages", () => {
    const [row] = buildRunTimeline([event("agent_message", { text: "hi" })]);
    expect(row).toMatchObject({ kind: "assistant", provider: "Agent" });
  });

  it("groups consecutive activity into one row and splits it at a message", () => {
    const rows = buildRunTimeline([
      event("agent_tool", { tool: "edit", title: "Update retry", status: "done" }),
      event("test_suite_run", { kind: "unit", phase: 1, result: "passed", duration_ms: 38000 }),
      event("agent_message", { text: "Next" }),
      event("agent_tool", { tool: "run_command", status: "running", command: "pnpm test" }),
    ]);
    expect(rows.map((row) => row.kind)).toEqual(["activity", "assistant", "activity"]);
    const [first, , last] = rows;
    expect(first).toMatchObject({ kind: "activity", entries: [{}, {}] });
    expect(last).toMatchObject({ kind: "activity", entries: [{ command: "pnpm test" }] });
  });

  it("marks failed tool calls and picks the icon from the payload", () => {
    const [row] = buildRunTimeline([
      event("agent_tool", { tool: "run_command", title: "Run tests", status: "failed", command: "pnpm test" }),
    ]);
    expect(row).toMatchObject({ kind: "activity" });
    const [entry] = entriesOf([row as RunTimelineRow]);
    expect(entry).toMatchObject({ label: "Run tests", icon: "command", failed: true, status: "failed" });
  });

  it("uses the edit icon for a diff without a command", () => {
    const [row] = buildRunTimeline([
      event("agent_tool", { tool: "edit", status: "done", files: 1, additions: 44, deletions: 12 }),
    ]);
    const [entry] = entriesOf([row as RunTimelineRow]);
    expect(entry).toMatchObject({ icon: "edit", detail: "1 files · +44 · -12", failed: false });
  });

  it("describes test suite results with phase and duration", () => {
    const [row] = buildRunTimeline([
      event("test_suite_run", { kind: "unit", phase: 1, result: "passed", duration_ms: 38000 }),
    ]);
    const [entry] = entriesOf([row as RunTimelineRow]);
    expect(entry).toMatchObject({
      label: "Unit suite passed",
      detail: "phase 1 · 38s",
      icon: "test",
      failed: false,
    });
  });

  it("renders stage changes as dividers with the stage number", () => {
    const rows = buildRunTimeline([event("stage_started", { stage: "build", outcome: "" })]);
    expect(rows).toEqual([
      { kind: "divider", id: "0", at: AT, label: "Build", detail: "Stage 06 · started", danger: false },
    ]);
  });

  it("maps the plan alias to the Plan stage", () => {
    const [row] = buildRunTimeline([event("stage_started", { stage: "plan", outcome: "ok" })]);
    expect(row).toMatchObject({ kind: "divider", label: "Plan", detail: "Stage 02 · ok" });
  });

  it("falls back to a generic entry for an unknown stage", () => {
    const [row] = buildRunTimeline([event("stage_started", { stage: "mystery" })]);
    const [entry] = entriesOf([row as RunTimelineRow]);
    expect(entry).toMatchObject({ label: "Stage started", detail: null });
  });

  it("renders gate events as dividers with their counts", () => {
    const rows = buildRunTimeline([
      event("gate_ready", { risky: 4 }),
      event("gate_decided", { decision: "approve", accepted: [1, 2] }),
    ]);
    expect(rows).toMatchObject([
      { kind: "divider", label: "Gate ready for review", detail: "4 risky", danger: false },
      { kind: "divider", label: "Gate approved", detail: "2 accepted", danger: false },
    ]);
  });

  it("marks a failed run as a danger divider", () => {
    const [row] = buildRunTimeline([
      event("run_finished", { status: "failed", exitName: "TESTS_FAILED" }),
    ]);
    expect(row).toMatchObject({
      kind: "divider",
      label: "Run failed",
      detail: "TESTS_FAILED",
      danger: true,
    });
  });

  it("uses the fallback text for a warning without a message", () => {
    const [row] = buildRunTimeline([event("warning", {})]);
    expect(row).toMatchObject({
      kind: "warning",
      text: "The engine reported a warning without a message.",
    });
  });

  it("humanizes unknown events and keeps a note when one is present", () => {
    const [row] = buildRunTimeline([event("review_verdict", { status: "approved" })]);
    const [entry] = entriesOf([row as RunTimelineRow]);
    expect(entry).toMatchObject({ label: "Review verdict", detail: "approved", icon: "event" });
  });

  it("shows the research crosscheck verdict with its counts", () => {
    const [row] = buildRunTimeline([
      event("research_crosscheck", { verdict: "issues", claimsChecked: 24, contradicted: 2, unverified: 3 }),
    ]);
    const [entry] = entriesOf([row as RunTimelineRow]);
    expect(entry).toMatchObject({
      label: "Research crosscheck",
      detail: "Issues found · 2 contradicted · 3 unverified",
      status: "issues",
      failed: false,
    });
  });

  it("falls back to the verdict label when the crosscheck has no counts", () => {
    const [row] = buildRunTimeline([event("research_crosscheck", { verdict: "issues" })]);
    const [entry] = entriesOf([row as RunTimelineRow]);
    expect(entry).toMatchObject({ detail: "Issues found" });
  });

  it("humanizes an unknown crosscheck verdict", () => {
    const [row] = buildRunTimeline([event("research_crosscheck", { verdict: "needs_review" })]);
    const [entry] = entriesOf([row as RunTimelineRow]);
    expect(entry).toMatchObject({ detail: "Needs review" });
  });

  it("maps an empty log to no rows", () => {
    expect(buildRunTimeline([])).toEqual([]);
  });
});

describe("stage and status helpers", () => {
  it("does not resolve inherited object keys as stages", () => {
    expect(parseStage("constructor")).toBeNull();
    expect(parseStage("__proto__")).toBeNull();
    expect(parseStage("toString")).toBeNull();
    expect(parseStage(42)).toBeNull();
  });

  it("marks stages before the current one done and after it pending", () => {
    expect(stageStateOf("intake", "build", "running")).toBe("done");
    expect(stageStateOf("build", "build", "running")).toBe("active");
    expect(stageStateOf("verify", "build", "running")).toBe("pending");
  });

  it("maps the current stage to the run status", () => {
    expect(stageStateOf("gate", "gate", "awaiting_approval")).toBe("blocked");
    expect(stageStateOf("gate", "gate", "failed")).toBe("failed");
    expect(stageStateOf("gate", "gate", "cancelled")).toBe("skipped");
    expect(stageStateOf("verify", "build", "completed")).toBe("done");
  });

  it("allows cancel only for live, stale or unknown runs", () => {
    expect(isCancelable("running")).toBe(true);
    expect(isCancelable("stale")).toBe(true);
    expect(isCancelable("completed")).toBe(false);
  });

  it("labels run statuses the way the run list does", () => {
    expect(statusLabelOf("awaiting_approval")).toBe("Needs you");
    expect(statusLabelOf("completed")).toBe("Done");
  });

  it("returns a gate only while it is undecided", () => {
    expect(pendingGateOf(null)).toBeNull();
    expect(pendingGateOf(gateFixture(false))).not.toBeNull();
    expect(pendingGateOf(gateFixture(true))).toBeNull();
  });
});

function gateFixture(decided: boolean): GateView {
  const base: GateView = {
    runId: "run-1",
    specSha256: "abc",
    tldr: "Ship the export",
    riskyPlan: [],
    riskySpec: [],
    nonGoals: [],
    notCovered: [],
    seats: [],
    policy: "workspace",
    budgetUsd: 1,
  };
  return decided
    ? { ...base, decided: { at: AT, decision: "approve", specSha256: "abc", accepted: [], corrected: [] } }
    : base;
}

describe("formatting", () => {
  it("formats durations, money, tokens and bytes", () => {
    expect(formatDuration(0)).toBe("0s");
    expect(formatDuration(65_000)).toBe("1m 05s");
    expect(formatDuration(3_900_000)).toBe("1h 05m");
    expect(formatUsd(undefined)).toBe("Not reported");
    expect(formatUsd(1.5)).toBe("$1.50");
    expect(formatTokens(1500)).toBe("1.5k");
    expect(formatBytes(2048)).toBe("2.0 KB");
  });

  it("names the repository from POSIX and Windows paths", () => {
    expect(repoName("/home/me/repo/")).toBe("repo");
    expect(repoName("C:\\work\\proj")).toBe("proj");
  });
});

describe("run timeline properties", () => {
  const NAMES = [
    "run_started",
    "stage_started",
    "agent_message",
    "agent_tool",
    "test_suite_run",
    "warning",
    "gate_ready",
    "gate_decided",
    "run_finished",
  ];
  const eventArb = fc.record({
    at: fc.constant(AT),
    run_id: fc.constant("run-1"),
    schema_version: fc.constant(1),
    event: fc.oneof(fc.constantFrom(...NAMES), fc.string({ maxLength: 20 })),
    data: fc.dictionary(
      fc.constantFrom(
        "prompt",
        "stage",
        "text",
        "tool",
        "status",
        "result",
        "risky",
        "accepted",
        "title",
        "command",
        "files",
        "duration_ms",
      ),
      fc.jsonValue(),
    ),
  });

  it("never throws and keeps row ids unique for arbitrary logs", () => {
    fc.assert(
      fc.property(fc.array(eventArb, { maxLength: 40 }), (events) => {
        const rows = buildRunTimeline(events);
        const ids = rows.flatMap((row) =>
          row.kind === "activity" ? row.entries.map((entry) => entry.id) : [row.id],
        );
        expect(new Set(ids).size).toBe(ids.length);
        expect(rows.length).toBeLessThanOrEqual(events.length);
      }),
    );
  });

  it("only ever returns known stages for arbitrary stage names", () => {
    fc.assert(
      fc.property(fc.string(), (value) => {
        const stage = parseStage(value);
        expect(stage === null || STAGES.includes(stage)).toBe(true);
      }),
    );
  });

  it("keeps every stage pending after the current one for any live status", () => {
    const statusArb = fc.constantFrom<RunStatus>("running", "awaiting_approval", "stale", "unknown");
    fc.assert(
      fc.property(fc.constantFrom(...STAGES), fc.constantFrom(...STAGES), statusArb, (stage, current, status) => {
        const currentIndex = STAGES.indexOf(current);
        const index = STAGES.indexOf(stage);
        if (index > currentIndex) expect(stageStateOf(stage, current, status)).toBe("pending");
      }),
    );
  });

  it("formats any non-negative duration as a compact clock", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 10 ** 12 }), (ms) => {
        expect(formatDuration(ms)).toMatch(/^(\d+h \d{2}m|\d+m \d{2}s|\d+s)$/);
      }),
    );
  });
});
