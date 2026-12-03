import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactElement } from "react";
import type { EngineEvent, Stage } from "../../shared/types";
import { formatClock, formatDuration, parseStage, stageLabel, stageNumber } from "./StageRail";
import { SafeMarkdown } from "./SafeMarkdown";
import { sanitizeText } from "../../shared/text";

interface BlockBase {
  key: string;
  at: string;
}

interface StageBlock extends BlockBase {
  kind: "stage";
  stage: Stage;
  outcome: string | null;
}

interface MessageBlock extends BlockBase {
  kind: "message";
  provider: string;
  text: string;
}

interface ToolBlock extends BlockBase {
  kind: "tool";
  provider: string;
  tool: string;
  title: string;
  status: string;
  command: string | null;
  files: number | null;
  additions: number | null;
  deletions: number | null;
}

interface TestBlock extends BlockBase {
  kind: "test";
  suite: string;
  phase: number | null;
  result: string;
  durationMs: number | null;
}

interface WarningBlock extends BlockBase {
  kind: "warning";
  text: string;
}

interface GateBlock extends BlockBase {
  kind: "gate";
  decision: string | null;
  specSha: string | null;
  risky: number | null;
  accepted: number | null;
  corrected: number | null;
}

interface EventBlock extends BlockBase {
  kind: "event";
  name: string;
  note: string;
}

type Block =
  | StageBlock
  | MessageBlock
  | ToolBlock
  | TestBlock
  | WarningBlock
  | GateBlock
  | EventBlock;

function asString(value: unknown): string {
  return typeof value === "string" ? sanitizeText(value) : "";
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asCount(value: unknown): number | null {
  return Array.isArray(value) ? value.length : asNumber(value);
}

const ACRONYMS: ReadonlySet<string> = new Set(["api", "acp", "ci", "csv", "id", "prd", "ui"]);

function humanize(name: string): string {
  const words = name.replace(/_/g, " ").trim();
  if (words.length === 0) return "Event";
  return words
    .split(" ")
    .map((word, index) => {
      if (ACRONYMS.has(word)) return word.toUpperCase();
      return index === 0 ? word.charAt(0).toUpperCase() + word.slice(1) : word;
    })
    .join(" ");
}

function toBlock(event: EngineEvent, index: number): Block {
  const key = `${event.at}-${index}-${event.event}`;
  const data = event.data;

  switch (event.event) {
    case "stage_started": {
      const stage = parseStage(data.stage);
      const outcome = asString(data.outcome);
      if (stage) return { kind: "stage", key, at: event.at, stage, outcome: outcome || null };
      return { kind: "event", key, at: event.at, name: "Stage", note: asString(data.stage) };
    }
    case "agent_message": {
      return {
        kind: "message",
        key,
        at: event.at,
        provider: asString(data.provider) || "Agent",
        text: asString(data.text),
      };
    }
    case "agent_tool": {
      const tool = asString(data.tool) || "tool";
      return {
        kind: "tool",
        key,
        at: event.at,
        provider: asString(data.provider) || "Agent",
        tool,
        title: asString(data.title) || humanize(tool),
        status: asString(data.status) || "unknown",
        command: asString(data.command) || null,
        files: asCount(data.files),
        additions: asNumber(data.additions),
        deletions: asNumber(data.deletions),
      };
    }
    case "test_suite_run": {
      return {
        kind: "test",
        key,
        at: event.at,
        suite: asString(data.kind) || "suite",
        phase: asNumber(data.phase),
        result: asString(data.result) || "unknown",
        durationMs: asNumber(data.duration_ms),
      };
    }
    case "warning": {
      return {
        kind: "warning",
        key,
        at: event.at,
        text: asString(data.text) || "The engine reported a warning without a message.",
      };
    }
    case "gate_ready": {
      return {
        kind: "gate",
        key,
        at: event.at,
        decision: null,
        specSha: asString(data.specSha256) || null,
        risky: asNumber(data.risky),
        accepted: null,
        corrected: null,
      };
    }
    case "gate_decided": {
      return {
        kind: "gate",
        key,
        at: event.at,
        decision: asString(data.decision) || "decided",
        specSha: asString(data.specSha256) || null,
        risky: asNumber(data.risky),
        accepted: asCount(data.accepted),
        corrected: asCount(data.corrected),
      };
    }
    default: {
      const note = [data.summary, data.status, data.verdict, data.decision, data.exitName, data.prompt]
        .map(asString)
        .find((value) => value.length > 0);
      return {
        kind: "event",
        key,
        at: event.at,
        name: humanize(event.event),
        note: note ?? "",
      };
    }
  }
}

function resultTone(result: string): string {
  if (result === "passed") return "good";
  if (result === "failed") return "bad";
  return "";
}

function decisionCopy(decision: string | null): string {
  if (decision === null) return "Gate ready for review";
  if (decision === "approve") return "Gate approved";
  if (decision === "reject") return "Gate rejected";
  if (decision === "changes") return "Changes requested at the gate";
  return `Gate ${decision}`;
}

function renderBlock(block: Block): ReactElement {
  switch (block.kind) {
    case "stage":
      return (
        <article className="event kind-stage" data-kind="stage" key={block.key}>
          <div className="event-time">{formatClock(block.at)}</div>
          <span className="event-icon" aria-hidden="true" />
          <div>
            <div className="event-title">{stageLabel(block.stage)}</div>
            <div className="event-actor">
              Stage {stageNumber(block.stage)}
              {block.outcome ? ` · ${block.outcome}` : " · started"}
            </div>
          </div>
        </article>
      );

    case "message":
      return (
        <article className="event kind-agent" data-kind="message" key={block.key}>
          <div className="event-time">{formatClock(block.at)}</div>
          <span className="event-icon" aria-hidden="true" />
          <div>
            <div className="event-title">Message</div>
            <div className="event-actor">{block.provider}</div>
            <SafeMarkdown className="markdown event-body" text={block.text} />
          </div>
        </article>
      );

    case "tool": {
      const hasDiff = block.additions !== null || block.deletions !== null;
      return (
        <article className="event kind-tool" data-kind="tool" key={block.key}>
          <div className="event-time">{formatClock(block.at)}</div>
          <span className="event-icon" aria-hidden="true" />
          <div>
            <div className="event-title">{block.title}</div>
            <div className="event-actor">
              {block.provider} · {block.tool}
            </div>
            {block.command ? (
              <div className="event-body">
                <code>{block.command}</code>
              </div>
            ) : null}
            <div className="event-details">
              <span className={`tag ${block.status === "failed" ? "bad" : "info"}`}>{block.status}</span>
              {block.files !== null ? <span className="tag">{block.files} files</span> : null}
              {hasDiff ? <span className="tag good">+{block.additions ?? 0}</span> : null}
              {hasDiff ? <span className="tag bad">−{block.deletions ?? 0}</span> : null}
            </div>
          </div>
        </article>
      );
    }

    case "test":
      return (
        <article className="event kind-test" data-kind="test" key={block.key}>
          <div className="event-time">{formatClock(block.at)}</div>
          <span className="event-icon" aria-hidden="true" />
          <div>
            <div className="event-title">
              {block.suite.charAt(0).toUpperCase() + block.suite.slice(1)} suite {block.result}
            </div>
            <div className="event-actor">
              {block.phase !== null ? `phase ${block.phase} · ` : ""}
              {block.durationMs !== null ? formatDuration(block.durationMs) : "duration not recorded"}
            </div>
            <div className="event-details">
              <span className={`tag ${resultTone(block.result)}`}>{block.result}</span>
            </div>
          </div>
        </article>
      );

    case "warning":
      return (
        <article className="event kind-warning" data-kind="warning" key={block.key}>
          <div className="event-time">{formatClock(block.at)}</div>
          <span className="event-icon" aria-hidden="true" />
          <div>
            <div className="event-title">Warning</div>
            <div className="event-body">{block.text}</div>
          </div>
        </article>
      );

    case "gate":
      return (
        <article className="event kind-gate" data-kind="gate" key={block.key}>
          <div className="event-time">{formatClock(block.at)}</div>
          <span className="event-icon" aria-hidden="true" />
          <div>
            <div className="event-title">{decisionCopy(block.decision)}</div>
            <div className="event-actor">
              {block.specSha ? `spec ${block.specSha.slice(0, 8)}` : "spec hash not recorded"}
            </div>
            <div className="event-details">
              {block.risky !== null ? <span className="tag warn">{block.risky} risky</span> : null}
              {block.accepted !== null ? <span className="tag good">{block.accepted} accepted</span> : null}
              {block.corrected !== null ? <span className="tag">{block.corrected} corrected</span> : null}
            </div>
          </div>
        </article>
      );

    case "event":
      return (
        <article className="event" data-kind="event" key={block.key}>
          <div className="event-time">{formatClock(block.at)}</div>
          <span className="event-icon" aria-hidden="true" />
          <div>
            <div className="event-title">{block.name}</div>
            {block.note ? <div className="event-body">{block.note}</div> : null}
          </div>
        </article>
      );
  }
}

interface TimelineProps {
  events: EngineEvent[];
  warnings: string[];
}

export function Timeline({ events, warnings }: TimelineProps) {
  const blocks = useMemo(() => events.map(toBlock), [events]);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const pinnedRef = useRef(true);
  const seenRef = useRef(events.length);
  const [pinned, setPinned] = useState(true);
  const [pending, setPending] = useState(0);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const grew = events.length - seenRef.current;
    seenRef.current = events.length;
    if (pinnedRef.current) {
      element.scrollTop = element.scrollHeight;
      setPending(0);
    } else if (grew > 0) {
      setPending((count) => count + grew);
    }
  }, [events.length]);

  function handleScroll(): void {
    const element = scrollRef.current;
    if (!element) return;
    const atLive = element.scrollHeight - element.scrollTop - element.clientHeight < 64;
    pinnedRef.current = atLive;
    setPinned(atLive);
    if (atLive) setPending(0);
  }

  function jumpToLive(): void {
    const element = scrollRef.current;
    pinnedRef.current = true;
    setPinned(true);
    setPending(0);
    if (!element) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    element.scrollTo({ top: element.scrollHeight, behavior: reduceMotion ? "auto" : "smooth" });
  }

  return (
    <section className="timeline" aria-label="Timeline">
      <div className="timeline-head">
        <span>Timeline</span>
        <span>{events.length} events</span>
      </div>

      <div
        className="timeline-list timeline-scroll"
        ref={scrollRef}
        onScroll={handleScroll}
        role="log"
        aria-label="Run events"
        style={{ maxHeight: "min(62vh, 720px)", overflowY: "auto" }}
      >
        {warnings.map((warning) => (
          <article className="event kind-warning" role="alert" key={warning}>
            <div className="event-time">warn</div>
            <span className="event-icon" aria-hidden="true" />
            <div>
              <div className="event-title">Warning</div>
              <div className="event-body">{warning}</div>
            </div>
          </article>
        ))}

        {blocks.length === 0 ? (
          <div className="timeline-empty">
            <p>No events yet. The run has not written to its log.</p>
          </div>
        ) : (
          blocks.map((block) => renderBlock(block))
        )}

        {!pinned ? (
          <button
            type="button"
            className="primary timeline-jump"
            onClick={jumpToLive}
            style={{ position: "sticky", bottom: 10, alignSelf: "flex-end", margin: "0 14px 12px" }}
          >
            {pending > 0 ? `Jump to live · ${pending} new` : "Jump to live"}
          </button>
        ) : null}
      </div>
    </section>
  );
}
