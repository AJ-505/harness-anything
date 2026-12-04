import { sanitizeText } from "../../shared/text";
import type {
  EngineEvent,
  GateView,
  RunStatus,
  RunSummary,
  Stage,
  StageState,
} from "../../shared/types";

export const STAGES: readonly Stage[] = [
  "intake",
  "lock",
  "research",
  "spec",
  "gate",
  "build",
  "verify",
  "done",
];

const STAGE_LABELS: Record<Stage, string> = {
  intake: "Intake",
  lock: "Plan",
  research: "Research",
  spec: "Spec",
  gate: "Gate",
  build: "Build",
  verify: "Verify",
  done: "Done",
};

const STAGE_ALIASES: Readonly<Record<string, Stage>> = {
  intake: "intake",
  plan: "lock",
  lock: "lock",
  research: "research",
  spec: "spec",
  gate: "gate",
  build: "build",
  verify: "verify",
  done: "done",
};

const ACRONYMS: ReadonlySet<string> = new Set(["api", "acp", "ci", "csv", "id", "prd", "ui"]);

const STATUS_LABELS: Record<RunStatus, string> = {
  running: "Running",
  awaiting_approval: "Needs you",
  completed: "Done",
  failed: "Failed",
  cancelled: "Cancelled",
  stale: "Stale",
  unknown: "Unknown",
};

const LIVE_STATUSES: ReadonlySet<RunStatus> = new Set(["running", "awaiting_approval"]);

const NOTE_KEYS = ["summary", "status", "verdict", "decision", "exitName", "prompt", "provider"];

const VERDICT_COPY: ReadonlyMap<string, string> = new Map([
  ["issues", "Issues found"],
  ["passed", "Passed"],
  ["failed", "Failed"],
]);

const WARNING_FALLBACK = "The engine reported a warning without a message.";

export type ActivityIcon = "command" | "edit" | "tool" | "test" | "event";

export interface ActivityEntry {
  id: string;
  at: string;
  icon: ActivityIcon;
  label: string;
  detail: string | null;
  command: string | null;
  status: string | null;
  failed: boolean;
}

export type RunTimelineRow =
  | { kind: "user"; id: string; at: string; text: string }
  | { kind: "assistant"; id: string; at: string; provider: string; text: string }
  | { kind: "warning"; id: string; at: string; text: string }
  | { kind: "divider"; id: string; at: string; label: string; detail: string | null; danger: boolean }
  | { kind: "activity"; id: string; at: string; entries: ActivityEntry[] };

type TimelineItem =
  | { kind: "entry"; entry: ActivityEntry }
  | Exclude<RunTimelineRow, { kind: "activity" }>;

export function stageLabel(stage: Stage): string {
  return STAGE_LABELS[stage];
}

export function stageNumber(stage: Stage): string {
  return String(STAGES.indexOf(stage) + 1).padStart(2, "0");
}

export function parseStage(value: unknown): Stage | null {
  if (typeof value !== "string" || !Object.hasOwn(STAGE_ALIASES, value)) return null;
  return STAGE_ALIASES[value] ?? null;
}

export function isLiveStatus(status: RunStatus): boolean {
  return LIVE_STATUSES.has(status);
}

export function isCancelable(status: RunStatus): boolean {
  return isLiveStatus(status) || status === "stale" || status === "unknown";
}

export function isResumable(status: RunStatus): boolean {
  return status === "cancelled" || status === "stale";
}

export function statusLabelOf(status: RunStatus): string {
  return STATUS_LABELS[status];
}

export function pendingGateOf(gate: GateView | null): GateView | null {
  return gate !== null && gate.decided === undefined ? gate : null;
}

export function stageStateOf(stage: Stage, current: Stage, status: RunStatus): StageState {
  if (status === "completed") return "done";
  const index = STAGES.indexOf(stage);
  const currentIndex = STAGES.indexOf(current);
  if (currentIndex < 0) return "pending";
  if (index < currentIndex) return "done";
  if (index > currentIndex) return "pending";
  switch (status) {
    case "awaiting_approval":
      return "blocked";
    case "failed":
      return "failed";
    case "cancelled":
      return "skipped";
    case "running":
    case "stale":
    case "unknown":
      return "active";
  }
}

export function runElapsed(
  run: Pick<RunSummary, "status" | "startedAt" | "lastEventAt">,
  now: number,
): string {
  const endIso = isLiveStatus(run.status)
    ? new Date(now).toISOString()
    : (run.lastEventAt ?? run.startedAt);
  return formatElapsed(run.startedAt, endIso);
}

export function repoName(repoDir: string): string {
  const parts = repoDir.split(/[\\/]/).filter((part) => part.length > 0);
  return parts[parts.length - 1] ?? repoDir;
}

export function formatDuration(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.round(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, "0")}m`;
  if (minutes > 0) return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
  return `${seconds}s`;
}

export function formatElapsed(startIso: string | null, endIso: string | null): string {
  if (!startIso) return "Not started";
  const start = Date.parse(startIso);
  if (Number.isNaN(start)) return "Unknown";
  const end = endIso ? Date.parse(endIso) : Date.now();
  if (Number.isNaN(end) || end < start) return "0s";
  return formatDuration(end - start);
}

export function formatClock(iso: string): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "--:--:--";
  return new Date(time).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export function formatFullTime(iso: string): string {
  const time = Date.parse(iso);
  return Number.isNaN(time) ? "Unknown time" : new Date(time).toLocaleString();
}

export function formatUsd(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return "Not reported";
  return `$${value.toFixed(2)}`;
}

export function formatTokens(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return "Not reported";
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return String(Math.round(value));
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function buildRunTimeline(events: readonly EngineEvent[]): RunTimelineRow[] {
  const items = events.flatMap((event, index) => {
    const item = itemFor(event, String(index));
    return item ? [item] : [];
  });
  return groupEntries(items);
}

function itemFor(event: EngineEvent, id: string): TimelineItem | null {
  const data = event.data;
  switch (event.event) {
    case "run_started": {
      const text = textOf(data.prompt);
      return text.length > 0 ? { kind: "user", id, at: event.at, text } : null;
    }
    case "agent_message":
      return {
        kind: "assistant",
        id,
        at: event.at,
        provider: textOf(data.provider, "Agent"),
        text: textOf(data.text),
      };
    case "agent_tool":
      return { kind: "entry", entry: toolEntry(event, id) };
    case "test_suite_run":
      return { kind: "entry", entry: testEntry(event, id) };
    case "research_crosscheck":
      return { kind: "entry", entry: crosscheckEntry(event, id) };
    case "warning":
      return { kind: "warning", id, at: event.at, text: textOf(data.text, WARNING_FALLBACK) };
    case "stage_started":
      return stageItem(event, id);
    case "gate_ready":
    case "gate_decided":
      return gateItem(event, id);
    case "run_finished":
      return finishedItem(event, id);
    default:
      return { kind: "entry", entry: genericEntry(event, id) };
  }
}

function stageItem(event: EngineEvent, id: string): TimelineItem {
  const stage = parseStage(event.data.stage);
  if (stage === null) return { kind: "entry", entry: genericEntry(event, id) };
  const outcome = textOf(event.data.outcome);
  return {
    kind: "divider",
    id,
    at: event.at,
    label: stageLabel(stage),
    detail: `Stage ${stageNumber(stage)} · ${outcome || "started"}`,
    danger: false,
  };
}

function gateItem(event: EngineEvent, id: string): TimelineItem {
  if (event.event === "gate_ready") {
    const risky = numberOf(event.data.risky);
    return {
      kind: "divider",
      id,
      at: event.at,
      label: "Gate ready for review",
      detail: risky !== null ? `${risky} risky` : null,
      danger: false,
    };
  }
  const accepted = countOf(event.data.accepted);
  return {
    kind: "divider",
    id,
    at: event.at,
    label: decisionCopy(textOf(event.data.decision, "decided")),
    detail: accepted !== null ? `${accepted} accepted` : null,
    danger: false,
  };
}

function finishedItem(event: EngineEvent, id: string): TimelineItem {
  const status = textOf(event.data.status, "finished");
  return {
    kind: "divider",
    id,
    at: event.at,
    label: `Run ${status}`,
    detail: textOf(event.data.exitName) || null,
    danger: status === "failed",
  };
}

function toolEntry(event: EngineEvent, id: string): ActivityEntry {
  const data = event.data;
  const command = textOf(data.command) || null;
  const diff = diffSummary(data);
  const status = textOf(data.status, "unknown");
  return {
    id,
    at: event.at,
    icon: command !== null ? "command" : diff !== null ? "edit" : "tool",
    label: textOf(data.title, humanize(textOf(data.tool, "tool"))),
    detail: diff,
    command,
    status,
    failed: status === "failed",
  };
}

function testEntry(event: EngineEvent, id: string): ActivityEntry {
  const data = event.data;
  const suite = textOf(data.kind, "suite");
  const result = textOf(data.result, "unknown");
  const phase = numberOf(data.phase);
  const duration = numberOf(data.duration_ms);
  const timing = duration !== null ? formatDuration(duration) : "duration not recorded";
  return {
    id,
    at: event.at,
    icon: "test",
    label: `${capitalize(suite)} suite ${result}`,
    detail: phase !== null ? `phase ${phase} · ${timing}` : timing,
    command: null,
    status: result,
    failed: result === "failed",
  };
}

function crosscheckEntry(event: EngineEvent, id: string): ActivityEntry {
  const verdict = textOf(event.data.verdict, "unknown");
  return {
    id,
    at: event.at,
    icon: "event",
    label: humanize(event.event),
    detail: crosscheckDetail(verdict, event.data),
    command: null,
    status: verdict,
    failed: false,
  };
}

function crosscheckDetail(verdict: string, data: Record<string, unknown>): string {
  const contradicted = numberOf(data.contradicted);
  const unverified = numberOf(data.unverified);
  const counts = [
    contradicted !== null ? `${contradicted} contradicted` : null,
    unverified !== null ? `${unverified} unverified` : null,
  ].filter((part): part is string => part !== null);
  return [VERDICT_COPY.get(verdict) ?? humanize(verdict), ...counts].join(" · ");
}

function genericEntry(event: EngineEvent, id: string): ActivityEntry {
  const note = NOTE_KEYS.map((key) => textOf(event.data[key])).find((value) => value.length > 0);
  return {
    id,
    at: event.at,
    icon: "event",
    label: humanize(event.event),
    detail: note ?? null,
    command: null,
    status: null,
    failed: false,
  };
}

function groupEntries(items: readonly TimelineItem[]): RunTimelineRow[] {
  const rows: RunTimelineRow[] = [];
  let open: Extract<RunTimelineRow, { kind: "activity" }> | null = null;
  for (const item of items) {
    if (item.kind !== "entry") {
      open = null;
      rows.push(item);
      continue;
    }
    if (open === null) {
      open = { kind: "activity", id: item.entry.id, at: item.entry.at, entries: [] };
      rows.push(open);
    }
    open.entries.push(item.entry);
  }
  return rows;
}

function decisionCopy(decision: string): string {
  if (decision === "approve") return "Gate approved";
  if (decision === "reject") return "Gate rejected";
  if (decision === "changes") return "Changes requested at the gate";
  return `Gate ${decision}`;
}

function diffSummary(data: Record<string, unknown>): string | null {
  const parts: string[] = [];
  const files = countOf(data.files);
  const additions = numberOf(data.additions);
  const deletions = numberOf(data.deletions);
  if (files !== null) parts.push(`${files} files`);
  if (additions !== null) parts.push(`+${additions}`);
  if (deletions !== null) parts.push(`-${deletions}`);
  return parts.length > 0 ? parts.join(" · ") : null;
}

function textOf(value: unknown, fallback = ""): string {
  if (typeof value !== "string") return fallback;
  const text = sanitizeText(value);
  return text.length > 0 ? text : fallback;
}

function numberOf(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function countOf(value: unknown): number | null {
  return Array.isArray(value) ? value.length : numberOf(value);
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function humanize(name: string): string {
  const words = name.replace(/_/g, " ").trim();
  if (words.length === 0) return "Event";
  return words
    .split(" ")
    .map((word, index) => {
      if (ACRONYMS.has(word)) return word.toUpperCase();
      return index === 0 ? capitalize(word) : word;
    })
    .join(" ");
}
