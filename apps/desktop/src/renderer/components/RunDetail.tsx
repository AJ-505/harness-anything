import { useEffect, useState } from "react";
import type { ApproveRequest, GateView, RunDetail as RunDetailData } from "../../shared/types";
import { EvidenceRail } from "./EvidenceRail";
import { StatusBadge } from "./RunList";
import { StageRail, formatElapsed, formatTokens, formatUsd, repoName, stageLabel } from "./StageRail";
import { Timeline } from "./Timeline";

interface RunDetailProps {
  run: RunDetailData;
  onBack(): void;
  onOpenGate(): void;
  onCancel(): void;
  onApprove?(request: ApproveRequest): void;
}

function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
}

function gateTitle(gate: GateView): string {
  if (!gate.decided) return "Review the spec before the build starts";
  if (gate.decided.decision === "approve") return "The gate was approved";
  if (gate.decided.decision === "reject") return "The gate was rejected";
  return "Changes were requested at the gate";
}

function approveAsWritten(run: RunDetailData, onApprove: (request: ApproveRequest) => void): void {
  const gate = run.gate;
  if (!gate) return;
  const accepted = [...gate.riskyPlan, ...gate.riskySpec].map((assumption) => assumption.index);
  onApprove({
    runId: run.id,
    specSha256: gate.specSha256,
    decision: "approve",
    accepted,
    corrected: [],
  });
}

export function RunDetail({ run, onBack, onOpenGate, onCancel, onApprove }: RunDetailProps) {
  const live = run.status === "running" || run.status === "awaiting_approval";
  const now = useNow(live);
  const elapsedEnd = live ? new Date(now).toISOString() : run.lastEventAt ?? run.startedAt;
  const elapsed = formatElapsed(run.startedAt, elapsedEnd);
  const cancelable = live || run.status === "stale" || run.status === "unknown";
  const gatePending = run.gate !== null && run.gate.decided === undefined;
  const riskyCount = run.gate ? run.gate.riskyPlan.length + run.gate.riskySpec.length : 0;
  const seatSummary = run.seats.map((seat) => `${seat.role} ${seat.provider}`).join(" / ");

  return (
    <article className="run-detail" aria-labelledby="run-detail-title">
      <header className="run-head">
        <div>
          <button type="button" className="link" onClick={onBack}>
            <span aria-hidden="true">←</span> All runs
          </button>
          <h1 id="run-detail-title">{run.title}</h1>
          <div className="run-sub">
            <StatusBadge status={run.status} />
            <span>
              <b>repo</b> <span title={run.repoDir}>{repoName(run.repoDir)}</span>
            </span>
            {run.branch ? (
              <span>
                <b>branch</b> {run.branch}
              </span>
            ) : null}
            <span>
              <b>stage</b> {stageLabel(run.stage)}
            </span>
            <span>
              <b>elapsed</b> {elapsed}
            </span>
            <span>
              <b>cost</b> {formatUsd(run.costUsd)}
            </span>
            <span>
              <b>tokens</b> {formatTokens(run.tokens)}
            </span>
            <span>
              <b>seats</b> {seatSummary.length > 0 ? seatSummary : "none resolved"}
            </span>
            <span>{run.statusSource === "derived by the app" ? "derived by the app" : "engine status"}</span>
          </div>
        </div>
        <div className="topbar-actions" style={{ flexShrink: 0 }}>
          <button
            type="button"
            className="ghost"
            onClick={onCancel}
            disabled={!cancelable}
            title={cancelable ? "Stop this run and keep its artifacts." : "This run is no longer running."}
          >
            Cancel
          </button>
        </div>
      </header>

      <StageRail stage={run.stage} status={run.status} />

      {run.gate ? (
        <section className="gate-card" aria-labelledby="run-gate-callout-title" style={{ marginBottom: 18 }}>
          <p className="eyebrow">{run.gate.decided ? "Gate decided" : "Gate ready"}</p>
          <h2 id="run-gate-callout-title">{gateTitle(run.gate)}</h2>
          <p>{run.gate.tldr}</p>
          <div className="run-sub">
            <span>
              <b>risky</b> {riskyCount}
            </span>
            <span>
              <b>policy</b> {run.gate.policy}
            </span>
            <span>
              <b>budget</b> {formatUsd(run.gate.budgetUsd)}
            </span>
            <span title={run.gate.specSha256}>
              <b>spec</b> {run.gate.specSha256.slice(0, 8)}
            </span>
          </div>
          <div className="topbar-actions">
            {gatePending ? (
              <>
                <button type="button" className="primary" onClick={onOpenGate}>
                  Review gate
                </button>
                {onApprove ? (
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => approveAsWritten(run, onApprove)}
                    title="Accepts every assumption exactly as written."
                  >
                    Approve as written
                  </button>
                ) : null}
              </>
            ) : run.gate.decided ? (
              <p className="muted">
                {run.gate.decided.decision} · {run.gate.decided.accepted.length} accepted
              </p>
            ) : null}
          </div>
        </section>
      ) : null}

      <div className="detail-grid">
        <Timeline events={run.events} warnings={run.warnings} />
        <EvidenceRail run={run} />
      </div>
    </article>
  );
}

export const RunDetailView = RunDetail;
