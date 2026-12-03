import { useMemo } from "react";
import type { EngineEvent, RunDetail, SeatView } from "../../shared/types";
import { formatClock, formatDay, formatDuration, formatTokens, formatUsd } from "./StageRail";

interface ChangeTurn {
  key: string;
  at: string;
  title: string;
  files: number | null;
  additions: number | null;
  deletions: number | null;
}

interface TestRun {
  key: string;
  at: string;
  suite: string;
  phase: number | null;
  result: string;
  durationMs: number | null;
}

interface ReviewRecord {
  key: string;
  at: string;
  status: string;
  summary: string;
}

interface EvidenceRailProps {
  run: RunDetail;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asCount(value: unknown): number | null {
  return Array.isArray(value) ? value.length : asNumber(value);
}

function isEditTool(event: EngineEvent): boolean {
  if (event.event !== "agent_tool") return false;
  return /^(edit|write|apply_patch|str_replace|patch)/i.test(asString(event.data.tool));
}

function toChangeTurn(event: EngineEvent, index: number): ChangeTurn {
  return {
    key: `${event.at}-${index}`,
    at: event.at,
    title: asString(event.data.title) || asString(event.data.tool) || "Edit",
    files: asCount(event.data.files),
    additions: asNumber(event.data.additions),
    deletions: asNumber(event.data.deletions),
  };
}

function toTestRun(event: EngineEvent, index: number): TestRun {
  return {
    key: `${event.at}-${index}`,
    at: event.at,
    suite: asString(event.data.kind) || "suite",
    phase: asNumber(event.data.phase),
    result: asString(event.data.result) || "unknown",
    durationMs: asNumber(event.data.duration_ms),
  };
}

function toReview(event: EngineEvent, index: number): ReviewRecord {
  return {
    key: `${event.at}-${index}`,
    at: event.at,
    status: asString(event.data.status) || "reviewed",
    summary: asString(event.data.summary),
  };
}

function sum(values: Array<number | null>): number {
  return values.reduce<number>((total, value) => total + (value ?? 0), 0);
}

function toneFor(value: string): string {
  if (value === "passed" || value === "approved") return "good";
  if (value === "failed" || value === "changes requested") return "bad";
  return "warn";
}

function SeatRows({ seats }: { seats: SeatView[] }) {
  if (seats.length === 0) {
    return <p className="muted">No seats resolved yet.</p>;
  }

  return (
    <>
      {seats.map((seat) => (
        <div className="evidence-row" key={`${seat.role}-${seat.provider}-${seat.model ?? "default"}`}>
          <span>{seat.role}</span>
          <strong>
            {seat.provider}
            {seat.model ? ` · ${seat.model}` : ""}
            {seat.independence ? ` · ${seat.independence}` : ""}
          </strong>
        </div>
      ))}
    </>
  );
}

export function EvidenceRail({ run }: EvidenceRailProps) {
  const changes = useMemo(
    () =>
      run.events.reduce<ChangeTurn[]>((turns, event, index) => {
        if (isEditTool(event)) turns.push(toChangeTurn(event, index));
        return turns;
      }, []),
    [run.events],
  );

  const tests = useMemo(
    () =>
      run.events.reduce<TestRun[]>((runs, event, index) => {
        if (event.event === "test_suite_run") runs.push(toTestRun(event, index));
        return runs;
      }, []),
    [run.events],
  );

  const reviews = useMemo(
    () =>
      run.events.reduce<ReviewRecord[]>((records, event, index) => {
        if (event.event === "review_verdict") records.push(toReview(event, index));
        return records;
      }, []),
    [run.events],
  );

  const additions = sum(changes.map((turn) => turn.additions));
  const deletions = sum(changes.map((turn) => turn.deletions));
  const files = sum(changes.map((turn) => turn.files));
  const latestTest = tests[tests.length - 1] ?? null;
  const latestReview = reviews[reviews.length - 1] ?? null;
  const recentChanges = changes.slice(-3).toReversed();
  const recentTests = tests.slice(-3).toReversed();
  const budget = run.gate?.budgetUsd ?? null;
  const cost = run.costUsd ?? null;
  const budgetPercent =
    budget !== null && budget > 0 && cost !== null ? Math.min(100, Math.round((cost / budget) * 100)) : null;

  return (
    <aside className="evidence" aria-label="Evidence">
      <section className="evidence-card" aria-labelledby="evidence-changes">
        <h3 id="evidence-changes">Changes</h3>
        {changes.length === 0 ? (
          <p className="muted">No file edits recorded yet.</p>
        ) : (
          <>
            <div className="evidence-row">
              <span>Diff</span>
              <strong>
                <span className="good">+{additions}</span> <span className="bad">−{deletions}</span>
              </strong>
            </div>
            <div className="evidence-row">
              <span>Files</span>
              <strong>{files}</strong>
            </div>
            {recentChanges.map((turn) => (
              <div className="evidence-row" key={turn.key}>
                <span>
                  {turn.title}
                  <br />
                  <time dateTime={turn.at}>{formatClock(turn.at)}</time>
                </span>
                <strong>
                  +{turn.additions ?? 0} −{turn.deletions ?? 0}
                </strong>
              </div>
            ))}
          </>
        )}
      </section>

      <section className="evidence-card" aria-labelledby="evidence-tests">
        <h3 id="evidence-tests">Tests</h3>
        <div className="evidence-row">
          <span>Suite</span>
          <strong className={toneFor(run.verification.tests)}>{run.verification.tests}</strong>
        </div>
        <div className="evidence-row">
          <span>Typecheck</span>
          <strong className={toneFor(run.verification.typecheck)}>{run.verification.typecheck}</strong>
        </div>
        {latestTest === null ? (
          <p className="muted">No suite has run yet.</p>
        ) : (
          <>
            <div className="evidence-row">
              <span>Latest</span>
              <strong className={toneFor(latestTest.result)}>
                {latestTest.suite} · {latestTest.result}
              </strong>
            </div>
            <div className="evidence-row">
              <span>Duration</span>
              <strong>{latestTest.durationMs !== null ? formatDuration(latestTest.durationMs) : "not recorded"}</strong>
            </div>
            {recentTests.slice(1).map((test) => (
              <div className="evidence-row" key={test.key}>
                <span>
                  {test.suite}
                  {test.phase !== null ? ` · phase ${test.phase}` : ""}
                </span>
                <strong className={toneFor(test.result)}>{test.result}</strong>
              </div>
            ))}
          </>
        )}
      </section>

      <section className="evidence-card" aria-labelledby="evidence-review">
        <h3 id="evidence-review">Review</h3>
        <div className="evidence-row">
          <span>Verdict</span>
          <strong className={toneFor(run.verification.reviewVerdict)}>{run.verification.reviewVerdict}</strong>
        </div>
        {latestReview === null ? (
          <p className="muted">No reviewer verdict recorded yet.</p>
        ) : (
          <>
            <div className="evidence-row">
              <span>Latest</span>
              <strong className={toneFor(latestReview.status)}>{latestReview.status}</strong>
            </div>
            {latestReview.summary ? <p className="muted">{latestReview.summary}</p> : null}
            <div className="evidence-row">
              <span>At</span>
              <strong>
                <time dateTime={latestReview.at}>{formatClock(latestReview.at)}</time>
              </strong>
            </div>
          </>
        )}
        <SeatRows seats={run.seats} />
      </section>

      <section className="evidence-card" aria-labelledby="evidence-cost">
        <h3 id="evidence-cost">Cost</h3>
        <div className="evidence-row">
          <span>Spent</span>
          <strong>{formatUsd(run.costUsd)}</strong>
        </div>
        <div className="evidence-row">
          <span>Tokens</span>
          <strong>{formatTokens(run.tokens)}</strong>
        </div>
        <div className="evidence-row">
          <span>Budget</span>
          <strong>{budget !== null ? formatUsd(budget) : "Not set"}</strong>
        </div>
        {budgetPercent !== null ? (
          <div
            className="meter"
            role="progressbar"
            aria-label="Budget used"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={budgetPercent}
          >
            <span style={{ width: `${budgetPercent}%` }} />
          </div>
        ) : null}
        {run.gate?.decided ? (
          <p className="muted">
            Gate {run.gate.decided.decision} on{" "}
            <time dateTime={run.gate.decided.at}>{formatDay(run.gate.decided.at)}</time>
          </p>
        ) : null}
      </section>

    </aside>
  );
}
