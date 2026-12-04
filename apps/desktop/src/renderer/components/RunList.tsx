import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import type { RunStatus, RunSummary } from "../../shared/types";
import { formatRelative, repoName, stageLabel } from "./StageRail";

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

export function StatusIcon({ shape }: { shape: StatusMeta["shape"] }) {
  const shared = { width: 12, height: 12, viewBox: "0 0 10 10", "aria-hidden": true, focusable: "false" } as const;
  if (shape === "triangle") return <svg {...shared}><path d="M3 2l5 3-5 3z" fill="currentColor" /></svg>;
  if (shape === "diamond") return <svg {...shared}><path d="M5 1l4 4-4 4-4-4z" fill="currentColor" /></svg>;
  if (shape === "circle") return <svg {...shared}><circle cx="5" cy="5" r="3.7" fill="none" stroke="currentColor" strokeWidth="1.3" /><path d="M3 5.2l1.4 1.4 2.6-2.8" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>;
  if (shape === "square") return <svg {...shared}><rect x="1.5" y="1.5" width="7" height="7" rx="1" fill="none" stroke="currentColor" strokeWidth="1.3" /><path d="M3.4 3.4l3.2 3.2M6.6 3.4L3.4 6.6" stroke="currentColor" strokeWidth="1.3" /></svg>;
  if (shape === "dash") return <svg {...shared}><path d="M2 5h6" stroke="currentColor" strokeWidth="2" /></svg>;
  if (shape === "dotted") return <svg {...shared}><circle cx="5" cy="5" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeDasharray="1.5 1.5" /></svg>;
  return <svg {...shared}><circle cx="5" cy="5" r="3.7" fill="none" stroke="currentColor" strokeWidth="1.3" /><text x="5" y="7.2" textAnchor="middle" fontSize="6" fill="currentColor">?</text></svg>;
}

export function StatusBadge({ status, className }: { status: RunStatus; className?: string }) {
  const meta = STATUS_META[status];
  return (
    <span className={`chip ${status}${className ? ` ${className}` : ""}`} data-status={status}>
      <StatusIcon shape={meta.shape} />
      <span>{meta.label}</span>
    </span>
  );
}

interface ProjectGroup {
  repoDir: string;
  name: string;
  initials: string;
  runs: RunSummary[];
}

function lastActivity(run: RunSummary): number {
  const stamp = Date.parse(run.lastEventAt ?? run.startedAt ?? "");
  return Number.isNaN(stamp) ? 0 : stamp;
}

function byActivityDescending(left: RunSummary, right: RunSummary): number {
  return lastActivity(right) - lastActivity(left);
}

function groupProjects(runs: RunSummary[]): ProjectGroup[] {
  const groups = new Map<string, RunSummary[]>();
  for (const run of runs) {
    const key = run.repoDir || "no-project";
    const list = groups.get(key) ?? [];
    list.push(run);
    groups.set(key, list);
  }
  return [...groups.entries()]
    .map(([repoDir, projectRuns]) => {
      const name = repoDir === "no-project" ? "No project" : repoName(repoDir);
      return {
        repoDir,
        name,
        initials: name.replace(/[^a-zA-Z0-9]/g, "").slice(0, 2).toUpperCase() || "NP",
        runs: projectRuns.toSorted(byActivityDescending),
      };
    })
    .toSorted((left, right) => lastActivity(right.runs[0]!) - lastActivity(left.runs[0]!));
}

function useMinuteClock(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

export function RunList({ runs, selectedId, onSelect, onNewRun }: {
  runs: RunSummary[];
  selectedId: string | null;
  onSelect(id: string): void;
  onNewRun(): void;
}) {
  const now = useMinuteClock();
  const projects = useMemo(() => groupProjects(runs), [runs]);
  const ordered = useMemo(() => projects.flatMap((project) => project.runs), [projects]);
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
    <section className="thread-list" aria-label="Runs">
      {ordered.length === 0 ? (
        <div className="thread-empty">
          <p>No runs yet.</p>
          <button type="button" className="foot-button" onClick={onNewRun}>Start a run</button>
        </div>
      ) : (
        projects.map((project) => (
          <section className="project-group" key={project.repoDir} aria-labelledby={`project-${project.initials}`}>
            <h2 className="project-head" id={`project-${project.initials}`}>
              <span className="project-avatar">{project.initials}</span>
              <span className="project-name">{project.name}</span>
              <span className="project-time">{formatRelative(project.runs[0]?.lastEventAt ?? null, now)}</span>
            </h2>
            <div className="project-runs">
              {project.runs.map((run) => {
                const index = ordered.indexOf(run);
                const selected = run.id === selectedId;
                return (
                  <button
                    key={run.id}
                    ref={(node) => { rowRefs.current[index] = node; }}
                    type="button"
                    data-run-id={run.id}
                    className={selected ? "thread-row selected" : "thread-row"}
                    tabIndex={index === focusIndex ? 0 : -1}
                    aria-current={selected ? "true" : undefined}
                    onClick={() => onSelect(run.id)}
                    onKeyDown={(event) => moveFocus(event, index)}
                  >
                    <span className="thread-copy">
                      <span className="thread-title">{run.title}</span>
                      <span className="thread-meta">
                        <span className="thread-branch">{run.branch ?? stageLabel(run.stage)}</span>
                        <span className="thread-time">{formatRelative(run.lastEventAt ?? run.startedAt, now)}</span>
                      </span>
                    </span>
                    <span className={`thread-status ${run.status}`} aria-label={STATUS_META[run.status].label}>
                      <StatusIcon shape={STATUS_META[run.status].shape} />
                    </span>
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
