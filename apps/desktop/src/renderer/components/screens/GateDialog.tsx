import { useRef, useState } from "react";
import type { ApproveRequest, Assumption, GateView } from "../../../shared/types";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "~/components/ui/dialog";
import { Textarea } from "~/components/ui/textarea";
import { cn } from "~/lib/utils";

interface GateDialogProps {
  gate: GateView;
  onApprove(request: ApproveRequest): void;
  onReject(note: string): void;
  onBack(): void;
}

type Decision = { kind: "accepted" } | { kind: "corrected"; text: string };

const SPEC_HASH = /^[0-9a-f]{64}$/;

const TAG_VARIANTS = {
  risky: "warning",
  safe: "success",
  defaulted: "outline",
} as const;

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
    <li
      className={cn(
        "rounded-xl border px-3.5 py-3",
        state === "undecided" && "bg-transparent dark:bg-input/32",
        state === "accepted" && "border-success/32 bg-success/4",
        state === "corrected" && "border-info/32 bg-info/4",
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className="flex size-5 shrink-0 items-center justify-center rounded-full bg-muted font-mono text-xs text-muted-foreground"
          aria-hidden="true"
        >
          {assumption.index}
        </span>
        <p className="min-w-0 flex-1 text-sm text-foreground">{assumption.text}</p>
        <Badge size="sm" variant={TAG_VARIANTS[assumption.tag]}>
          {assumption.tag}
        </Badge>
      </div>

      {assumption.reason ? (
        <p className="mt-1.5 ps-8 text-xs text-muted-foreground">{assumption.reason}</p>
      ) : null}

      {editing ? (
        <div className="mt-3 space-y-2 ps-8">
          <label className="text-xs font-medium text-foreground" htmlFor={fieldId}>
            Your correction for assumption {assumption.index}
          </label>
          <Textarea
            id={fieldId}
            rows={2}
            value={draft}
            onChange={(event) => onDraft(event.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="xs"
              variant="default"
              onClick={onSave}
              disabled={draft.trim().length === 0}
            >
              Save correction
            </Button>
            <Button type="button" size="xs" variant="ghost" onClick={onCancel}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2 ps-8">
          <Button
            type="button"
            size="xs"
            variant={decision?.kind === "accepted" ? "default" : "outline"}
            aria-pressed={decision?.kind === "accepted"}
            onClick={onAccept}
          >
            Accept
          </Button>
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={decision?.kind === "corrected" ? onEdit : onCorrect}
          >
            Correct
          </Button>
          {decision?.kind === "corrected" ? (
            <p className="text-xs text-foreground">
              <span className="font-medium">Corrected:</span> {decision.text}
            </p>
          ) : null}
        </div>
      )}
    </li>
  );
}

export function GateDialog({ gate, onApprove, onReject, onBack }: GateDialogProps) {
  const [decisions, setDecisions] = useState<Record<number, Decision>>({});
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [notCoveredOpen, setNotCoveredOpen] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const popupRef = useRef<HTMLDivElement>(null);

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
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onBack();
      }}
    >
      <DialogPopup ref={popupRef} initialFocus={popupRef} className="max-w-3xl" aria-label="Approval gate">
        <DialogHeader>
          <div>
            <Button type="button" size="xs" variant="ghost-muted" onClick={onBack}>
              Back to run
            </Button>
          </div>
          <DialogDescription className="text-xs font-medium">
            Approval gate · <span className="font-mono text-foreground">{gate.runId}</span>
          </DialogDescription>
          <DialogTitle>{decisionSentence}</DialogTitle>
        </DialogHeader>

        <DialogPanel>
          <section className="space-y-2" aria-labelledby="gate-spec-title">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-foreground" id="gate-spec-title">
                Spec
              </h2>
              <div className="flex min-w-0 items-center gap-2">
                <span className="text-xs text-muted-foreground">SHA-256</span>
                <code className="min-w-0 break-all font-mono text-xs text-foreground">{gate.specSha256}</code>
              </div>
            </div>
            {!hashValid ? (
              <p
                role="alert"
                className="relative rounded-xl border border-error/32 bg-error-surface px-3.5 py-3 text-sm text-error-foreground [&_svg]:text-error"
              >
                This hash is not a 64-character lowercase hex digest. The engine would refuse the approval, so it is
                blocked here until the gate reloads.
              </p>
            ) : null}
            <p className="text-sm text-muted-foreground">{gate.tldr}</p>
          </section>

          <section className="space-y-3" aria-labelledby="gate-assumptions-title">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-foreground" id="gate-assumptions-title">
                Risky assumptions
              </h2>
              <p className="text-xs text-muted-foreground" aria-live="polite">
                {decided} of {assumptions.length} decided
              </p>
            </div>
            <ol className="space-y-2">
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

          <section className="space-y-2" aria-labelledby="gate-scope-title">
            <h2 className="text-sm font-semibold text-foreground" id="gate-scope-title">
              Non-goals
            </h2>
            <ul className="list-disc space-y-1 ps-5 text-sm text-muted-foreground">
              {gate.nonGoals.map((goal) => (
                <li key={goal}>{goal}</li>
              ))}
            </ul>
          </section>

          <section className="space-y-2" aria-labelledby="gate-not-covered-title">
            <h2 className="text-sm font-semibold text-foreground" id="gate-not-covered-title">
              Not covered
            </h2>
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-expanded={notCoveredOpen}
              aria-controls="gate-not-covered-body"
              onClick={() => setNotCoveredOpen((open) => !open)}
            >
              {notCoveredOpen ? "Hide" : "Show"} what this run will not cover ({gate.notCovered.length})
            </Button>
            {notCoveredOpen ? (
              <ul className="list-disc space-y-1 ps-5 text-sm text-muted-foreground" id="gate-not-covered-body">
                {gate.notCovered.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : null}
          </section>

          <section className="space-y-3" aria-labelledby="gate-authority-title">
            <h2 className="text-sm font-semibold text-foreground" id="gate-authority-title">
              What you are authorizing
            </h2>
            <table className="w-full text-sm">
              <caption className="mb-2 text-start text-xs text-muted-foreground">Seats for this build</caption>
              <thead className="border-b text-start text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 pe-3 text-start font-medium">
                    Role
                  </th>
                  <th scope="col" className="py-2 pe-3 text-start font-medium">
                    Provider
                  </th>
                  <th scope="col" className="py-2 pe-3 text-start font-medium">
                    Model
                  </th>
                  <th scope="col" className="py-2 text-start font-medium">
                    Independence
                  </th>
                </tr>
              </thead>
              <tbody>
                {gate.seats.map((seat) => (
                  <tr className="border-b last:border-b-0" key={`${seat.role}-${seat.provider}`}>
                    <th scope="row" className="py-2 pe-3 text-start font-medium text-foreground">
                      {seat.role}
                    </th>
                    <td className="py-2 pe-3 text-muted-foreground">{seat.provider}</td>
                    <td className="py-2 pe-3 text-muted-foreground">{seat.model ?? "Default"}</td>
                    <td className="py-2 text-muted-foreground">{seat.independence ?? "Not stated"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <dl className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border bg-muted/30 p-3">
                <dt className="text-xs font-medium text-muted-foreground">Policy</dt>
                <dd className="mt-1 text-sm font-medium text-foreground">{gate.policy}</dd>
                <dd className="mt-1 text-xs text-muted-foreground">
                  The gate cannot raise policy. Lower it in run settings.
                </dd>
              </div>
              <div className="rounded-lg border bg-muted/30 p-3">
                <dt className="text-xs font-medium text-muted-foreground">Budget</dt>
                <dd className="mt-1 text-sm font-medium text-foreground">{gate.budgetUsd} USD</dd>
                <dd className="mt-1 text-xs text-muted-foreground">Hard cap for the run.</dd>
              </div>
            </dl>
          </section>

          <section className="space-y-3" aria-labelledby="gate-decision-title">
            <h2 className="text-sm font-semibold text-foreground" id="gate-decision-title">
              Decision
            </h2>
            <div aria-live="polite">
              {canApprove ? (
                <p className="text-sm text-success">Everything required for approval is in place.</p>
              ) : (
                <ul className="space-y-1">
                  {blockers.map((blocker) => (
                    <li className="text-sm text-warning-foreground" key={blocker}>
                      {blocker}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {rejecting ? (
              <div className="space-y-2 rounded-xl border border-destructive/32 p-3" id="gate-reject-panel">
                <label className="text-sm font-medium text-foreground" htmlFor="gate-reject-reason">
                  Why are you rejecting this spec? The run stays resumable from its saved spec.
                </label>
                <Textarea
                  id="gate-reject-reason"
                  rows={3}
                  value={rejectReason}
                  onChange={(event) => setRejectReason(event.target.value)}
                  aria-describedby="gate-reject-hint"
                />
                <p className="text-xs text-muted-foreground" id="gate-reject-hint">
                  A reason is required.
                </p>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={reject}
                    disabled={rejectReason.trim().length === 0}
                  >
                    Reject run
                  </Button>
                </div>
              </div>
            ) : null}
          </section>
        </DialogPanel>
        <DialogFooter>
          <Button
            type="button"
            variant="destructive-outline"
            aria-expanded={rejecting}
            aria-controls="gate-reject-panel"
            onClick={() => setRejecting((open) => !open)}
          >
            {rejecting ? "Cancel reject" : "Reject this run"}
          </Button>
          <Button type="button" variant="default" onClick={approve} disabled={!canApprove}>
            {corrected > 0 ? "Approve with corrections" : "Approve and build"}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
