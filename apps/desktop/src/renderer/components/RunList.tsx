import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import type { RunStatus, RunSummary } from "../../shared/types";
import { formatRelative, formatUsd, repoName, stageLabel } from "./StageRail";

interface StatusMeta {
  label: string;
  shape: "triangle" | "diamond" | "circle" | "square" | "dash" | "dotted" | "question";
}

export const STATUS_META: Record<RunStatus, StatusMeta> = {
  running: { label: "Running", shape: "triangle" },
  awaiting_approval: { label: "Needs you", shape: "diamond" },
  completed: { label: "Done", shape: "circle" },
  failed: { label: "Failed", shape: "square" },
  cancelled: { label: "Cancelled", shape: "dash" },
  stale: { label: "Stale", shape: "dotted" },
  unknown: { label: "Unknown", shape: "question" },
};

export function statusLabel(status: RunStatus): string {
  return STATUS_META[status].label;
}

function StatusIcon({ shape }: { shape: StatusMeta["shape"] }) {
  const shared = {
    width: 10,
    height: 10,
    viewBox: "0 0 10 10",
    "aria-hidden": true,
    focusable: "false",
  } as const;

  if (shape === "triangle") {
    return (
      <svg {...shared}>
        <path d="M3 2l5 3-5 3z" fill="currentColor" />
      </svg>
    );
  }
  if (shape === "diamond") {
    return (
      <svg {...shared}>
        <path d="M5 1l4 4-4 4-4-4z" fill="currentColor" />
      </svg>
    );
  }
  if (shape === "circle") {
    return (
      <svg {...shared}>
        <circle cx="5" cy="5" r="3.8" fill="none" stroke="currentColor" strokeWidth="1.4" />
        <path d="M3 5.2l1.4 1.4 2.6-2.8" fill="none" stroke="currentColor" strokeWidth="1.4" />
      </svg>
    );
  }
  if (shape === "square") {
    return (
      <svg {...shared}>
        <rect x="1.4" y="1.4" width="7.2" height="7.2" rx="1" fill="none" stroke="currentColor" strokeWidth="1.4" />
        <path d="M3.4 3.4l3.2 3.2M6.6 3.4L3.4 6.6" stroke="currentColor" strokeWidth="1.4" />
      </svg>
    );
  }
  if (shape === "dash") {
    return (
      <svg {...shared}>
        <path d="M2 5h6" stroke="currentColor" strokeWidth="2" />
      </svg>
    );
  }
  if (shape === "dotted") {
    return (
      <svg {...shared}>
        <circle cx="5" cy="5" r="3.6" fill="none" stroke="currentColor" strokeWidth="1.4" strokeDasharray="1.5 1.5" />
      </svg>
    );
  }
  return (
    <svg {...shared}>
      <circle cx="5" cy="5" r="3.8" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <text x="5" y="7.4" textAnchor="middle" fontSize="6.5" fill="currentColor">
        ?
      </text>
    </svg>
  );
}

interface StatusBadgeProps {
  status: RunStatus;
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const meta = STATUS_META[status];
  return (
    <span
      className={`chip ${status}${className ? ` ${className}` : ""}`}
      data-status={status}
      style={{ whiteSpace: "nowrap" }}
    >
      <StatusIcon shape={meta.shape} />
      <span>{meta.label}</span>
    </span>
  );
}

interface RunListProps {
  runs: RunSummary[];
  selectedId: string | null;
  onSelect(id: string): void;
  onNewRun(): void;
}

type GroupKey = "needs-you" | "running" | "recent";

interface RunGroup {
  key: GroupKey;
  label: string;
  runs: RunSummary[];
}

const SETTLED_STATUSES: ReadonlySet<RunStatus> = new Set(["completed", "cancelled"]);

function lastActivity(run: RunSummary): number {
  const stamp = Date.parse(run.lastEventAt ?? run.startedAt ?? "");
  return Number.isNaN(stamp) ? 0 : stamp;
}

function byActivityDescending(left: RunSummary, right: RunSummary): number {
  return lastActivity(right) - lastActivity(left);
}

function belongsToNeedsYou(run: RunSummary): boolean {
  if (run.status === "awaiting_approval") return true;
  return run.needsAttention && !SETTLED_STATUSES.has(run.status);
}

function groupRuns(runs: RunSummary[]): RunGroup[] {
  const needsYou: RunSummary[] = [];
  const running: RunSummary[] = [];
  const recent: RunSummary[] = [];

  for (const run of runs) {
    if (belongsToNeedsYou(run)) needsYou.push(run);
    else if (run.status === "running") running.push(run);
    else recent.push(run);
  }

  const groups: RunGroup[] = [
    { key: "needs-you", label: "Needs you", runs: needsYou.toSorted(byActivityDescending) },
    { key: "running", label: "Running", runs: running.toSorted(byActivityDescending) },
    { key: "recent", label: "Recent", runs: recent.toSorted(byActivityDescending) },
  ];

  return groups.filter((group) => group.runs.length > 0);
}

function useMinuteClock(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

export function RunList({ runs, selectedId, onSelect, onNewRun }: RunListProps) {
  const now = useMinuteClock();
  const groups = useMemo(() => groupRuns(runs), [runs]);
  const ordered = useMemo(() => groups.flatMap((group) => group.runs), [groups]);
  const selectedIndex = ordered.findIndex((run) => run.id === selectedId);
  const [focusIndex, setFocusIndex] = useState(selectedIndex >= 0 ? selectedIndex : 0);
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const next = ordered.findIndex((run) => run.id === selectedId);
    if (next >= 0) setFocusIndex(next);
  }, [ordered, selectedId]);

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, index: number): void {
    const count = ordered.length;
    if (count === 0) return;

    let next: number | null = null;
    if (event.key === "ArrowDown") next = (index + 1) % count;
    else if (event.key === "ArrowUp") next = (index - 1 + count) % count;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = count - 1;

    if (next === null) return;
    event.preventDefault();
    setFocusIndex(next);
    rowRefs.current[next]?.focus();
  }

  return (
    <section className="run-list" aria-label="Runs">
      <h2 className="run-group-title">
        <span>Runs</span>
        <span className="rule" aria-hidden="true" />
        <button type="button" className="link" onClick={onNewRun}>
          New run
        </button>
      </h2>

      {ordered.length === 0 ? (
        <p className="muted">No runs yet. Start a run and it will appear here.</p>
      ) : (
        groups.map((group) => (
          <section className="run-group" key={group.key} aria-labelledby={`run-list-${group.key}`}>
            <h3 className="run-group-title" id={`run-list-${group.key}`}>
              <span>{group.label}</span>
              <span className="rule" aria-hidden="true" />
              <span className="nav-count">{group.runs.length}</span>
            </h3>
            <div>
              {group.runs.map((run) => {
                const index = ordered.indexOf(run);
                const isSelected = run.id === selectedId;
                return (
                  <button
                    type="button"
                    key={run.id}
                    ref={(element) => {
                      rowRefs.current[index] = element;
                    }}
                    className={`run-row${isSelected ? " active" : ""}`}
                    aria-current={isSelected ? "true" : undefined}
                    aria-label={`${run.title}. ${statusLabel(run.status)}. ${stageLabel(run.stage)} stage. ${repoName(run.repoDir)}.`}
                    tabIndex={index === focusIndex ? 0 : -1}
                    onClick={() => onSelect(run.id)}
                    onFocus={() => setFocusIndex(index)}
                    onKeyDown={(event) => moveFocus(event, index)}
                  >
                    <span className={`run-dot ${run.status}`} aria-hidden="true" />
                    <div>
                      <div className="run-title">{run.title}</div>
                      <div className="run-meta" style={{ alignItems: "center" }}>
                        <span className="stage">{stageLabel(run.stage)}</span>
                        <span>{formatRelative(run.lastEventAt, now)}</span>
                        {run.costUsd !== undefined ? <span>{formatUsd(run.costUsd)}</span> : null}
                        <StatusBadge status={run.status} />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ))
      )}
    </section>
  );
}
