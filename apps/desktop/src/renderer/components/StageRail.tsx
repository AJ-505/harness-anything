import type { RunStatus, Stage, StageState } from "../../shared/types";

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

const STAGE_STATE_LABELS: Record<StageState, string> = {
  pending: "Pending",
  active: "Active",
  done: "Done",
  blocked: "Blocked",
  skipped: "Skipped",
  failed: "Failed",
};

const STAGE_ALIASES: Record<string, Stage> = {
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

export function stageLabel(stage: Stage): string {
  return STAGE_LABELS[stage];
}

export function stageStateLabel(state: StageState): string {
  return STAGE_STATE_LABELS[state];
}

export function stageNumber(stage: Stage): string {
  const index = STAGES.indexOf(stage);
  return String(index + 1).padStart(2, "0");
}

export function parseStage(value: unknown): Stage | null {
  if (typeof value !== "string") return null;
  return STAGE_ALIASES[value] ?? null;
}

export function stageState(stage: Stage, current: Stage, status: RunStatus): StageState {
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

export function repoName(repoDir: string): string {
  const parts = repoDir.split(/[\\/]/).filter((part) => part.length > 0);
  const last = parts[parts.length - 1];
  return last ?? repoDir;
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

export function formatRelative(iso: string | null, now: number): string {
  if (!iso) return "No events";
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "Unknown time";
  const elapsed = Math.max(0, now - time);
  if (elapsed < 45_000) return "Just now";
  if (elapsed < 3_600_000) {
    const minutes = Math.max(1, Math.floor(elapsed / 60_000));
    return `${minutes}m ago`;
  }
  if (elapsed < 86_400_000) {
    const hours = Math.max(1, Math.floor(elapsed / 3_600_000));
    return `${hours}h ago`;
  }
  const days = Math.max(1, Math.floor(elapsed / 86_400_000));
  return `${days}d ago`;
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

export function formatDay(iso: string): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "Unknown date";
  return new Date(time).toLocaleDateString(undefined, { month: "short", day: "numeric" });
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

interface StageRailProps {
  stage: Stage;
  status: RunStatus;
}

export function StageRail({ stage, status }: StageRailProps) {
  return (
    <nav className="stage-rail" aria-label="Run stages">
      {STAGES.map((item) => {
        const state = stageState(item, stage, status);
        const isCurrent = state === "active" || state === "blocked" || state === "failed";
        return (
          <div
            key={item}
            className={`stage ${state}`}
            data-stage={item}
            data-state={state}
            aria-current={isCurrent ? "step" : undefined}
          >
            <div className="stage-label">
              <span aria-hidden="true">{stageNumber(item)}</span> {stageLabel(item)}
            </div>
            <div className="stage-state">
              <span>{stageStateLabel(state)}</span>
            </div>
            <div className="stage-bar" aria-hidden="true">
              <span />
            </div>
          </div>
        );
      })}
    </nav>
  );
}
