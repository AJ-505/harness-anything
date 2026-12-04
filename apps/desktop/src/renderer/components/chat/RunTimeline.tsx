import { useMemo, type ReactNode } from "react";
import {
  CircleDot,
  FlaskConical,
  Pencil,
  Shield,
  Terminal,
  TriangleAlert,
  Wrench,
  type LucideIcon,
} from "lucide-react";

import { SafeMarkdown } from "~/components/SafeMarkdown";
import { InlineButton } from "~/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import { withOccurrenceKeys } from "~/lib/occurrenceKeys";
import { cn } from "~/lib/utils";
import {
  buildRunTimeline,
  formatClock,
  formatFullTime,
  pendingGateOf,
  type ActivityEntry,
  type ActivityIcon,
  type RunTimelineRow,
} from "../../lib/runTimeline";
import type { GateView, RunDetail } from "../../../shared/types";
import { WorkLogBlock, WorkLogList, WorkLogRow } from "./WorkLog";

const ACTIVITY_ICONS: Record<ActivityIcon, LucideIcon> = {
  command: Terminal,
  edit: Pencil,
  tool: Wrench,
  test: FlaskConical,
  event: CircleDot,
};

const ROW_SPACING: Record<RunTimelineRow["kind"], string | undefined> = {
  user: "pb-4",
  assistant: "group/assistant pb-4",
  warning: "pb-2",
  divider: "pb-2",
  activity: undefined,
};

const MARKDOWN_CLASS =
  "chat-markdown w-full min-w-0 text-foreground [overflow-wrap:anywhere] [word-break:break-word]";

export function RunTimeline({
  run,
  onOpenGate,
}: {
  run: RunDetail;
  onOpenGate(): void;
}) {
  const rows = useMemo(() => buildRunTimeline(run.events), [run.events]);
  const gate = pendingGateOf(run.gate);
  if (rows.length === 0 && run.warnings.length === 0 && gate === null) {
    return <EmptyTimeline />;
  }
  return (
    <>
      {withOccurrenceKeys(run.warnings, (text) => text).map(({ key, item: text }) => (
        <TimelineRow key={key} kind="warning" className={ROW_SPACING.warning}>
          <WarningBody text={text} />
        </TimelineRow>
      ))}
      {rows.map((row) => (
        <TimelineRow key={row.id} kind={row.kind} className={ROW_SPACING[row.kind]}>
          <RowBody row={row} />
        </TimelineRow>
      ))}
      {gate ? (
        <TimelineRow kind="gate" className="pb-4">
          <GateBody gate={gate} onOpenGate={onOpenGate} />
        </TimelineRow>
      ) : null}
    </>
  );
}

function TimelineRow({
  kind,
  className,
  children,
}: {
  kind: string;
  className?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className="messages-timeline-row-frame">
      <div className="chat-content-lane overflow-x-clip" data-timeline-root="true">
        <div className={className} data-timeline-row-kind={kind}>
          {children}
        </div>
      </div>
    </div>
  );
}

function EmptyTimeline() {
  return (
    <div className="flex h-full items-center justify-center ps-(--chat-lane-inset-start) pe-(--chat-lane-inset-end)">
      <p className="text-sm text-muted-foreground">No events recorded for this run yet.</p>
    </div>
  );
}

function RowBody({ row }: { row: RunTimelineRow }) {
  switch (row.kind) {
    case "user":
      return <UserBody text={row.text} />;
    case "assistant":
      return <AssistantBody provider={row.provider} at={row.at} text={row.text} />;
    case "warning":
      return <WarningBody text={row.text} />;
    case "divider":
      return <DividerBody label={row.label} detail={row.detail} danger={row.danger} />;
    case "activity":
      return <ActivityBody entries={row.entries} />;
  }
}

function UserBody({ text }: { text: string }) {
  return (
    <div className="group @container flex flex-col items-end gap-1">
      <div className="relative min-w-0 max-w-[80%] rounded-2xl text-message-foreground bg-message p-3">
        <h3 className="sr-only select-none">You</h3>
        <SafeMarkdown text={text} className={MARKDOWN_CLASS} />
      </div>
    </div>
  );
}

function AssistantBody({ provider, at, text }: { provider: string; at: string; text: string }) {
  return (
    <div className="relative min-w-0 px-1 py-0.5">
      <h3 className="sr-only select-none">{provider}</h3>
      <div data-thread-find-text="true">
        <SafeMarkdown text={text} className={MARKDOWN_CLASS} />
      </div>
      <div className="mt-1.5 flex items-center gap-2 text-xs tabular-nums transition-opacity duration-200 opacity-0 pointer-coarse:opacity-100 focus-within:opacity-100 group-hover/assistant:opacity-100">
        <Tooltip>
          <TooltipTrigger render={<p className="text-muted-foreground text-xs tabular-nums" />}>
            {formatClock(at)}
          </TooltipTrigger>
          <TooltipPopup>{formatFullTime(at)}</TooltipPopup>
        </Tooltip>
      </div>
    </div>
  );
}

function WarningBody({ text }: { text: string }) {
  return (
    <WorkLogRow
      data-run-entry-kind="warning"
      icon={
        <span className="flex size-4 items-center justify-center text-warning">
          <TriangleAlert className="block size-4 shrink-0 stroke-2" />
        </span>
      }
      label={<span className="text-sm font-medium text-warning">Warning</span>}
    >
      <p className="ms-7 whitespace-pre-wrap break-words py-1 text-sm leading-relaxed text-foreground/80">
        {text}
      </p>
    </WorkLogRow>
  );
}

function DividerBody({
  label,
  detail,
  danger,
}: {
  label: string;
  detail: string | null;
  danger: boolean;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-2 py-2 text-2xs text-muted-foreground",
        danger && "text-destructive",
      )}
    >
      <span aria-hidden="true" className="h-px flex-1 bg-border/70" />
      <span className="flex min-w-0 flex-wrap items-center justify-center gap-1.5 rounded-full px-2 py-1">
        <span className="font-medium">{label}</span>
        {detail ? (
          <span className="inline-flex min-w-0 items-center opacity-70 max-w-80 truncate">
            {"·\u00a0"}
            {detail}
          </span>
        ) : null}
      </span>
      <span aria-hidden="true" className="h-px flex-1 bg-border/70" />
    </div>
  );
}

function ActivityBody({ entries }: { entries: ActivityEntry[] }) {
  return (
    <WorkLogBlock>
      <WorkLogList>
        <section aria-label="Activity">
          {entries.map((entry) => (
            <EntryRow key={entry.id} entry={entry} />
          ))}
        </section>
      </WorkLogList>
    </WorkLogBlock>
  );
}

function EntryRow({ entry }: { entry: ActivityEntry }) {
  const Icon = ACTIVITY_ICONS[entry.icon];
  return (
    <WorkLogRow
      data-run-entry-kind={entry.icon}
      icon={
        <span
          className={cn(
            "flex size-4 items-center justify-center",
            entry.failed ? "text-destructive" : "text-icon-muted",
          )}
          role={entry.failed ? "img" : undefined}
          aria-label={entry.failed ? "Tool call failed" : undefined}
        >
          <Icon className="block size-4 shrink-0 stroke-2" />
        </span>
      }
      label={
        <div className="min-w-0 flex-1 overflow-hidden">
          <p className="flex min-w-0 w-full items-baseline gap-1.5 text-sm leading-relaxed">
            <span
              className={cn(
                "min-w-0 flex-1 truncate",
                entry.failed && "font-medium text-destructive",
              )}
            >
              {entry.label}
            </span>
            {entry.detail ? (
              <span className="min-w-0 truncate text-muted-foreground">{entry.detail}</span>
            ) : null}
          </p>
        </div>
      }
      trailing={<RowTimestamp at={entry.at} />}
    >
      {entry.command ? (
        <div className="ms-7.5 flex min-w-0 flex-col gap-1 pb-1 text-xs">
          <code
            tabIndex={0}
            className="block max-h-40 min-w-0 overflow-auto whitespace-pre-wrap font-mono text-xs leading-5 text-foreground select-text! wrap-anywhere [scrollbar-width:thin] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
          >
            {entry.command}
          </code>
        </div>
      ) : null}
    </WorkLogRow>
  );
}

function RowTimestamp({ at }: { at: string }) {
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="pointer-events-none absolute me-1 shrink-0 whitespace-nowrap rounded-md text-muted-foreground text-xs tabular-nums opacity-0 group-hover/timeline-row:pointer-events-auto group-hover/timeline-row:static group-hover/timeline-row:opacity-100 group-focus-within/timeline-row:pointer-events-auto group-focus-within/timeline-row:static group-focus-within/timeline-row:opacity-100" />}>
        {formatClock(at)}
      </TooltipTrigger>
      <TooltipPopup>{formatFullTime(at)}</TooltipPopup>
    </Tooltip>
  );
}

function GateBody({ gate, onOpenGate }: { gate: GateView; onOpenGate(): void }) {
  return (
    <WorkLogRow
      role="group"
      aria-label="Gate waiting for approval"
      data-run-entry-kind="gate"
      icon={
        <span className="flex size-4 items-center justify-center text-warning">
          <Shield className="block size-4 shrink-0 stroke-2" />
        </span>
      }
      label={
        <span className="text-sm font-medium text-warning">Gate waiting for your decision</span>
      }
      wrapLabel
    >
      <div className="ms-7.5 flex min-w-0 flex-col gap-1 pb-1 text-xs">
        <p className="whitespace-pre-wrap break-words text-foreground/80">{gate.tldr}</p>
        <InlineButton tone="picker" onClick={onOpenGate}>
          Open gate
        </InlineButton>
      </div>
    </WorkLogRow>
  );
}
