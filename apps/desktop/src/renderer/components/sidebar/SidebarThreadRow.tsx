import {
  BotIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  GitBranchIcon,
  MessageCircleQuestionIcon,
  type LucideIcon,
} from "lucide-react";
import type { KeyboardEvent } from "react";
import { memo } from "react";

import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import { cn } from "~/lib/utils";
import {
  repoLabel,
  resolveRunIndicatorTone,
  sidebarRunTimestamp,
  type RunIndicatorTone,
} from "../../lib/runGrouping";
import { formatCompactRelativeTime, formatWorkingDuration } from "../../lib/timestampFormat";
import type { RunSummary } from "../../../shared/types";
import { ProjectFavicon } from "./ProjectFavicon";

interface TonePresentation {
  readonly label: string;
  readonly icon: LucideIcon;
  readonly className: string;
}

const TONE_PRESENTATION = {
  working: { label: "Working", icon: CircleDashedIcon, className: "text-info-foreground" },
  input: {
    label: "Input",
    icon: MessageCircleQuestionIcon,
    className: "text-indigo-600 dark:text-indigo-300",
  },
  failed: { label: "Failed", icon: CircleAlertIcon, className: "text-error-foreground" },
  done: { label: "Done", icon: CircleCheckIcon, className: "text-success-foreground" },
} as const satisfies Record<RunIndicatorTone, TonePresentation>;

interface SidebarRunRowProps {
  run: RunSummary;
  isActive: boolean;
  nowMs: number;
  navigationParent?: string | undefined;
  onSelect: (runId: string) => void;
}

function compactRunTime(run: RunSummary, nowMs: number): string {
  const timestamp = sidebarRunTimestamp(run);
  return timestamp === null ? "" : formatCompactRelativeTime(timestamp, nowMs);
}

function WorkingDuration({ run, nowMs }: { run: RunSummary; nowMs: number }) {
  const startedMs = run.startedAt === null ? Number.NaN : Date.parse(run.startedAt);
  if (Number.isNaN(startedMs)) return null;
  return <span className="tabular-nums">{formatWorkingDuration(nowMs - startedMs)}</span>;
}

function TopStatus({
  tone,
  run,
  nowMs,
  iconClassName,
}: {
  tone: RunIndicatorTone;
  run: RunSummary;
  nowMs: number;
  iconClassName: string;
}) {
  const { label, icon: Icon, className } = TONE_PRESENTATION[tone];
  return (
    <span className={cn("inline-flex items-center gap-1 font-medium", className)}>
      <Icon aria-hidden className={cn("shrink-0", iconClassName)} />
      {label}
      {tone === "working" ? (
        <span aria-hidden>
          <WorkingDuration run={run} nowMs={nowMs} />
        </span>
      ) : null}
    </span>
  );
}

function ProviderStack({ run }: { run: RunSummary }) {
  const builder = run.seats[0];
  if (builder === undefined) return null;
  return (
    <span className="inline-flex shrink-0 items-center" title={builder.provider}>
      <BotIcon aria-hidden className="size-4 shrink-0 opacity-60" />
    </span>
  );
}

function selectOnKey(event: KeyboardEvent<HTMLDivElement>, onActivate: () => void) {
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  onActivate();
}

function cardSurfaceClassName(tone: RunIndicatorTone | null, isActive: boolean) {
  const recede = !isActive && tone === "working";
  return cn(
    "group/sidebar-row relative w-full cursor-pointer overflow-hidden rounded-md text-left outline-none select-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    isActive
      ? "bg-sidebar-row-active text-sidebar-foreground light:ring-1 light:ring-inset light:ring-sidebar-border/70"
      : recede
        ? "text-sidebar-muted-foreground/75 hover:bg-sidebar-row-hover hover:text-sidebar-foreground"
        : "bg-transparent text-sidebar-foreground hover:bg-sidebar-row-hover",
    recede &&
      "opacity-70 transition-opacity hover:opacity-100 focus-within:opacity-100 motion-reduce:transition-none",
  );
}

function cardTitleClassName(tone: RunIndicatorTone | null, isActive: boolean) {
  const recede = !isActive && tone === "working";
  return cn(
    "min-w-0 flex-1 text-start text-sm transition-opacity motion-reduce:transition-none",
    recede ? "font-normal" : "font-medium",
    "truncate",
    recede
      ? "text-foreground/75 group-hover/sidebar-row:text-foreground group-focus-visible/sidebar-row:text-foreground"
      : tone === "failed"
        ? "text-foreground/95"
        : "text-foreground",
  );
}

export const SidebarRunCard = memo(function SidebarRunCard({
  run,
  isActive,
  nowMs,
  navigationParent,
  onSelect,
}: SidebarRunRowProps) {
  const tone = resolveRunIndicatorTone(run.status);
  const projectName = repoLabel(run.repoDir);
  const metaLineEmpty = !run.branch;
  const select = () => onSelect(run.id);
  return (
    <li
      data-thread-item={run.id}
      className={cn(
        "list-none py-0.5 [content-visibility:auto] [contain-intrinsic-size:auto_78px]",
        metaLineEmpty && "[contain-intrinsic-size:auto_58px]",
      )}
    >
      <Tooltip>
        <TooltipTrigger
          render={
            <div
              role="button"
              tabIndex={0}
              data-sidebar-row={run.id}
              data-sidebar-parent={navigationParent}
              aria-label={tone ? `${run.title}, ${TONE_PRESENTATION[tone].label}` : run.title}
              aria-current={isActive ? "page" : undefined}
              data-testid="sidebar-row-card"
              className={cardSurfaceClassName(tone, isActive)}
              onClick={select}
              onKeyDown={(event) => selectOnKey(event, select)}
            />
          }
        >
          <span className="sr-only">{run.title}</span>
          <div
            className={cn(
              "relative z-10 h-[4.875rem] px-(--sidebar-row-content-inset) py-(--sidebar-content-inset)",
              metaLineEmpty && "h-auto",
            )}
          >
            <div className="flex h-5 min-w-0 items-center gap-1.5">
              <ProjectFavicon projectName={projectName} className="size-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate font-normal text-secondary-label text-xs">
                {projectName}
              </span>
              <span className="relative ml-auto flex h-5 min-w-8 shrink-0 items-stretch justify-end text-xs">
                <span className="flex items-center self-center justify-self-end tabular-nums text-secondary-label">
                  {tone ? (
                    <TopStatus
                      tone={tone}
                      run={run}
                      nowMs={nowMs}
                      iconClassName="size-4"
                    />
                  ) : (
                    compactRunTime(run, nowMs)
                  )}
                </span>
              </span>
            </div>
            <div className="mt-1 flex min-w-0 items-center gap-1.5">
              <span aria-hidden className={cardTitleClassName(tone, isActive)}>
                {run.title}
              </span>
              {metaLineEmpty ? <ProviderStack run={run} /> : null}
            </div>
            {metaLineEmpty ? null : (
              <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-secondary-label text-xs">
                <GitBranchIcon aria-hidden className="size-3.5 shrink-0 text-icon-muted" />
                <span className="flex min-w-0 flex-1 truncate">{run.branch}</span>
                <span aria-hidden className="pointer-events-none ml-auto inline-flex shrink-0 items-center gap-1">
                  <ProviderStack run={run} />
                </span>
              </div>
            )}
          </div>
        </TooltipTrigger>
        <TooltipPopup side="right" align="start" sideOffset={4}>
          <div className="min-w-0 truncate text-foreground/75">{projectName}</div>
          {run.branch ? (
            <div className="flex min-w-0 items-center gap-2">
              <GitBranchIcon className="size-3 shrink-0 stroke-muted-foreground" />
              <div className="min-w-0 truncate text-foreground/75">{run.branch}</div>
            </div>
          ) : null}
        </TooltipPopup>
      </Tooltip>
    </li>
  );
});

export const SidebarRunSlimRow = memo(function SidebarRunSlimRow({
  run,
  isActive,
  nowMs,
  navigationParent,
  onSelect,
}: SidebarRunRowProps) {
  const tone = resolveRunIndicatorTone(run.status);
  const recede = !isActive && tone !== "failed";
  const projectName = repoLabel(run.repoDir);
  const select = () => onSelect(run.id);
  return (
    <li
      data-thread-item={run.id}
      className="list-none [content-visibility:auto] [contain-intrinsic-size:auto_--spacing(9)]"
    >
      <Tooltip>
        <TooltipTrigger
          render={
            <div
              role="button"
              tabIndex={0}
              data-sidebar-row={run.id}
              data-sidebar-parent={navigationParent}
              aria-label={run.title}
              aria-current={isActive ? "page" : undefined}
              data-testid="sidebar-row-slim"
              className={cn(
                "group/sidebar-row relative w-full cursor-pointer overflow-hidden rounded-md text-left outline-none select-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                isActive
                  ? "bg-sidebar-row-active text-sidebar-foreground light:ring-1 light:ring-inset light:ring-sidebar-border/70"
                  : recede
                    ? "text-sidebar-muted-foreground/75 hover:bg-sidebar-row-hover hover:text-sidebar-foreground"
                    : "bg-transparent text-sidebar-foreground hover:bg-sidebar-row-hover",
                "flex h-9 items-center gap-2.5 px-2.5",
              )}
              onClick={select}
              onKeyDown={(event) => selectOnKey(event, select)}
            />
          }
        >
          <span className="sr-only">{run.title}</span>
          <div className="contents">
            <span
              className={cn(
                "flex shrink-0 items-center transition-opacity",
                !isActive &&
                  "opacity-40 grayscale group-focus-within/sidebar-row:opacity-100 group-focus-within/sidebar-row:grayscale-0 group-hover/sidebar-row:opacity-100 group-hover/sidebar-row:grayscale-0",
              )}
            >
              <ProjectFavicon projectName={projectName} className="size-4" />
            </span>
            <span
              aria-hidden
              className={cn(
                "min-w-0 flex-1 truncate text-start text-sm transition-opacity motion-reduce:transition-none group-focus-within/sidebar-row:text-foreground group-hover/sidebar-row:text-foreground",
                recede ? "font-normal text-secondary-label" : "font-medium",
                !recede && (isActive ? "text-foreground" : "text-secondary-label/70"),
              )}
            >
              {run.title}
            </span>
            <span className="relative ml-auto flex h-6 min-w-8 shrink-0 items-center justify-end">
              <span className="inline-flex justify-end tabular-nums text-secondary-label transition-opacity">
                <span className="text-xs">{compactRunTime(run, nowMs)}</span>
              </span>
            </span>
          </div>
        </TooltipTrigger>
        <TooltipPopup side="right" align="start" sideOffset={4}>
          <div className="min-w-0 truncate text-foreground/75">{projectName}</div>
          {run.branch ? (
            <div className="flex min-w-0 items-center gap-2">
              <GitBranchIcon className="size-3 shrink-0 stroke-muted-foreground" />
              <div className="min-w-0 truncate text-foreground/75">{run.branch}</div>
            </div>
          ) : null}
        </TooltipPopup>
      </Tooltip>
    </li>
  );
});

interface SidebarSearchResultRowProps {
  run: RunSummary;
  nowMs: number;
  isHighlighted: boolean;
  isActive: boolean;
  resultId: string;
  onHighlight: () => void;
  onSelect: (runId: string) => void;
}

function scrollHighlightedResultIntoView(node: HTMLLIElement | null) {
  node?.scrollIntoView({ block: "nearest" });
}

export const SidebarSearchResultRow = memo(function SidebarSearchResultRow({
  run,
  nowMs,
  isHighlighted,
  isActive,
  resultId,
  onHighlight,
  onSelect,
}: SidebarSearchResultRowProps) {
  const projectName = repoLabel(run.repoDir);
  const highlighted = isHighlighted || isActive;
  return (
    <li
      ref={isHighlighted ? scrollHighlightedResultIntoView : undefined}
      role="presentation"
      className="list-none"
    >
      <button
        id={resultId}
        type="button"
        role="option"
        tabIndex={-1}
        aria-selected={isHighlighted}
        aria-current={isActive ? "page" : undefined}
        aria-label={`${run.title} · ${projectName}`}
        onMouseMove={onHighlight}
        onClick={() => onSelect(run.id)}
        className={cn(
          "group/sidebar-row group/v2-row flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-1 text-left text-sm outline-none",
          highlighted
            ? "bg-sidebar-row-active text-sidebar-foreground"
            : "text-sidebar-muted-foreground/75 hover:bg-sidebar-row-hover hover:text-sidebar-foreground",
        )}
      >
        <ProjectFavicon projectName={projectName} className="size-4 shrink-0" />
        <span className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="min-w-0 flex-1 truncate font-medium text-foreground">{run.title}</span>
          <span className="w-8 shrink-0 text-right text-xs text-muted-foreground/55 tabular-nums">
            {compactRunTime(run, nowMs)}
          </span>
        </span>
      </button>
    </li>
  );
});
