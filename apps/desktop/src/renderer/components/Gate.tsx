import { useState } from "react";
import type { ApproveRequest, Assumption, GateView } from "../../shared/types";

interface GateProps {
  gate: GateView;
  onApprove(request: ApproveRequest): void;
  onReject(note: string): void;
  onBack(): void;
}

type Decision = { kind: "accepted" } | { kind: "corrected"; text: string };

const SPEC_HASH = /^[0-9a-f]{64}$/;

interface AssumptionRowProps {
  assumption: Assumption;
  decision: Decision | undefined;
  editing: boolean;
  draft: string;
  onAccept(): void;
  onCorrect(): void;
  onEdit(): void;
  onDraft(text: string): void;
  onSave(): void;
  onCancel(): void;
}

function AssumptionRow({
  assumption,
  decision,
  editing,
  draft,
  onAccept,
  onCorrect,
  onEdit,
  onDraft,
  onSave,
  onCancel,
}: AssumptionRowProps) {
  const fieldId = `gate-correction-${assumption.index}`;
  const state = decision?.kind ?? "undecided";

  return (
    <li className={`gate-assumption gate-assumption--${state}`}>
      <div className="gate-assumption-head">
        <span className="gate-assumption-index" aria-hidden="true">
          {assumption.index}
        </span>
        <p className="gate-assumption-text">{assumption.text}</p>
        <span className={`gate-tag gate-tag--${assumption.tag}`}>{assumption.tag}</span>
      </div>

      {assumption.reason ? <p className="gate-assumption-reason">{assumption.reason}</p> : null}

      {editing ? (
        <div className="gate-correction">
          <label className="gate-correction-label" htmlFor={fieldId}>
            Your correction for assumption {assumption.index}
          </label>
          <textarea
            className="gate-correction-field"
            id={fieldId}
            rows={2}
            value={draft}
            onChange={(event) => onDraft(event.target.value)}
          />
          <div className="gate-correction-actions">
            <button
              className="gate-button gate-button--save"
              type="button"
              onClick={onSave}
              disabled={draft.trim().length === 0}
            >
              Save correction
            </button>
            <button className="gate-button gate-button--quiet" type="button" onClick={onCancel}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="gate-assumption-actions">
          <button
            className="gate-button gate-button--accept"
            type="button"
            aria-pressed={decision?.kind === "accepted"}
            onClick={onAccept}
          >
            Accept
          </button>
          <button
            className="gate-button gate-button--correct"
            type="button"
            onClick={decision?.kind === "corrected" ? onEdit : onCorrect}
          >
            Correct
          </button>
          {decision?.kind === "corrected" ? (
            <p className="gate-assumption-correction">
              <span className="gate-assumption-correction-label">Corrected:</span> {decision.text}
            </p>
          ) : null}
        </div>
      )}
    </li>
  );
}

export function Gate({ gate, onApprove, onReject, onBack }: GateProps) {
  const [decisions, setDecisions] = useState<Record<number, Decision>>({});
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [notCoveredOpen, setNotCoveredOpen] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  const assumptions = [...gate.riskyPlan, ...gate.riskySpec];
  const hashValid = SPEC_HASH.test(gate.specSha256);
  const decided = assumptions.filter((assumption) => decisions[assumption.index] !== undefined).length;
  const corrected = assumptions.filter((assumption) => decisions[assumption.index]?.kind === "corrected").length;
  const allDecided = assumptions.every((assumption) => {
    const decision = decisions[assumption.index];
    return decision !== undefined && (decision.kind === "accepted" || decision.text.trim().length > 0);
  });

  const blockers: string[] = [];
  if (!hashValid) {
    blockers.push("The spec hash on screen is not 64 lowercase hex characters. Reload the gate before approving.");
  }
  if (!allDecided) {
    const remaining = assumptions.length - decided;
    blockers.push(
      `${remaining} risky assumption${remaining === 1 ? "" : "s"} still ${remaining === 1 ? "needs" : "need"} a decision.`,
    );
  }
  if (editing !== null) blockers.push("A correction is still open. Save or cancel it.");
  if (!notCoveredOpen) blockers.push("Open the Not covered section.");
  const canApprove = blockers.length === 0;

  const decisionSentence = `Approve this spec and authorize a build on ${gate.seats.length} seat${
    gate.seats.length === 1 ? "" : "s"
  }, budget ${gate.budgetUsd} USD, policy ${gate.policy}.`;

  function saveCorrection(index: number) {
    const text = draft.trim();
    if (text.length === 0) return;
    setDecisions((current) => ({ ...current, [index]: { kind: "corrected", text } }));
    setEditing(null);
    setDraft("");
  }

  function accept(index: number) {
    setDecisions((current) => ({ ...current, [index]: { kind: "accepted" } }));
    if (editing === index) {
      setEditing(null);
      setDraft("");
    }
  }

  function startCorrection(assumption: Assumption) {
    const decision = decisions[assumption.index];
    setEditing(assumption.index);
    setDraft(decision?.kind === "corrected" ? decision.text : "");
  }

  function approve() {
    if (!canApprove) return;
    const accepted = assumptions
      .filter((assumption) => decisions[assumption.index]?.kind === "accepted")
      .map((assumption) => assumption.index);
    const corrections = assumptions.flatMap((assumption) => {
      const decision = decisions[assumption.index];
      return decision?.kind === "corrected" ? [{ index: assumption.index, text: decision.text.trim() }] : [];
    });
    onApprove({
      runId: gate.runId,
      specSha256: gate.specSha256,
      decision: "approve",
      accepted,
      corrected: corrections,
    });
  }

  function reject() {
    const note = rejectReason.trim();
    if (note.length === 0) return;
    onReject(note);
  }

  return (
    <article className="gate" aria-labelledby="gate-title">
      <header className="gate-header">
        <button className="gate-back" type="button" onClick={onBack}>
          Back to run
        </button>
        <p className="gate-eyebrow">
          Approval gate · <span className="gate-run-id">{gate.runId}</span>
        </p>
        <h1 className="gate-title" id="gate-title">
          {decisionSentence}
        </h1>
      </header>

      <section className="gate-spec" aria-labelledby="gate-spec-title">
        <div className="gate-spec-head">
          <h2 className="gate-section-title" id="gate-spec-title">
            Spec
          </h2>
          <div className="gate-hash">
            <span className="gate-hash-label">SHA-256</span>
            <code className="gate-hash-value">{gate.specSha256}</code>
          </div>
        </div>
        {!hashValid ? (
          <p className="gate-warning" role="alert">
            This hash is not a 64-character lowercase hex digest. The engine would refuse the approval, so it is
            blocked here until the gate reloads.
          </p>
        ) : null}
        <p className="gate-tldr">{gate.tldr}</p>
      </section>

      <section className="gate-assumptions" aria-labelledby="gate-assumptions-title">
        <div className="gate-section-head">
          <h2 className="gate-section-title" id="gate-assumptions-title">
            Risky assumptions
          </h2>
          <p className="gate-progress" aria-live="polite">
            {decided} of {assumptions.length} decided
          </p>
        </div>
        <ol className="gate-assumption-list">
          {assumptions.map((assumption) => (
            <AssumptionRow
              key={assumption.index}
              assumption={assumption}
              decision={decisions[assumption.index]}
              editing={editing === assumption.index}
              draft={editing === assumption.index ? draft : ""}
              onAccept={() => accept(assumption.index)}
              onCorrect={() => startCorrection(assumption)}
              onEdit={() => startCorrection(assumption)}
              onDraft={setDraft}
              onSave={() => saveCorrection(assumption.index)}
              onCancel={() => {
                setEditing(null);
                setDraft("");
              }}
            />
          ))}
        </ol>
      </section>

      <section className="gate-scope" aria-labelledby="gate-scope-title">
        <h2 className="gate-section-title" id="gate-scope-title">
          Non-goals
        </h2>
        <ul className="gate-scope-list">
          {gate.nonGoals.map((goal) => (
            <li className="gate-scope-item" key={goal}>
              {goal}
            </li>
          ))}
        </ul>
      </section>

      <section className="gate-not-covered" aria-labelledby="gate-not-covered-title">
        <h2 className="gate-section-title" id="gate-not-covered-title">
          Not covered
        </h2>
        <button
          className="gate-disclosure"
          type="button"
          aria-expanded={notCoveredOpen}
          aria-controls="gate-not-covered-body"
          onClick={() => setNotCoveredOpen((open) => !open)}
        >
          {notCoveredOpen ? "Hide" : "Show"} what this run will not cover ({gate.notCovered.length})
        </button>
        {notCoveredOpen ? (
          <ul className="gate-not-covered-list" id="gate-not-covered-body">
            {gate.notCovered.map((item) => (
              <li className="gate-not-covered-item" key={item}>
                {item}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="gate-authority" aria-labelledby="gate-authority-title">
        <h2 className="gate-section-title" id="gate-authority-title">
          What you are authorizing
        </h2>
        <table className="gate-seats">
          <caption className="gate-seats-caption">Seats for this build</caption>
          <thead>
            <tr>
              <th scope="col">Role</th>
              <th scope="col">Provider</th>
              <th scope="col">Model</th>
              <th scope="col">Independence</th>
            </tr>
          </thead>
          <tbody>
            {gate.seats.map((seat) => (
              <tr className="gate-seat" key={`${seat.role}-${seat.provider}`}>
                <th scope="row">{seat.role}</th>
                <td>{seat.provider}</td>
                <td>{seat.model ?? "Default"}</td>
                <td>{seat.independence ?? "Not stated"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <dl className="gate-limits">
          <div className="gate-limit">
            <dt className="gate-limit-label">Policy</dt>
            <dd className="gate-limit-value">{gate.policy}</dd>
            <dd className="gate-limit-note">The gate cannot raise policy. Lower it in run settings.</dd>
          </div>
          <div className="gate-limit">
            <dt className="gate-limit-label">Budget</dt>
            <dd className="gate-limit-value">{gate.budgetUsd} USD</dd>
            <dd className="gate-limit-note">Hard cap for the run.</dd>
          </div>
        </dl>
      </section>

      <section className="gate-decision" aria-labelledby="gate-decision-title">
        <h2 className="gate-section-title" id="gate-decision-title">
          Decision
        </h2>
        <div className="gate-blockers" aria-live="polite">
          {canApprove ? (
            <p className="gate-blockers-ready">Everything required for approval is in place.</p>
          ) : (
            <ul className="gate-blockers-list">
              {blockers.map((blocker) => (
                <li className="gate-blocker" key={blocker}>
                  {blocker}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="gate-actions">
          <button
            className="gate-button gate-button--reject"
            type="button"
            aria-expanded={rejecting}
            aria-controls="gate-reject-panel"
            onClick={() => setRejecting((open) => !open)}
          >
            {rejecting ? "Cancel reject" : "Reject this run"}
          </button>
          <button className="gate-button gate-button--approve" type="button" onClick={approve} disabled={!canApprove}>
            {corrected > 0 ? "Approve with corrections" : "Approve and build"}
          </button>
        </div>

        {rejecting ? (
          <div className="gate-reject" id="gate-reject-panel">
            <label className="gate-reject-label" htmlFor="gate-reject-reason">
              Why are you rejecting this spec? The run stays resumable from its saved spec.
            </label>
            <textarea
              className="gate-reject-field"
              id="gate-reject-reason"
              rows={3}
              value={rejectReason}
              onChange={(event) => setRejectReason(event.target.value)}
              aria-describedby="gate-reject-hint"
            />
            <p className="gate-reject-hint" id="gate-reject-hint">
              A reason is required.
            </p>
            <button
              className="gate-button gate-button--reject-confirm"
              type="button"
              onClick={reject}
              disabled={rejectReason.trim().length === 0}
            >
              Reject run
            </button>
          </div>
        ) : null}
      </section>
    </article>
  );
}
