import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "~/lib/utils";
import { isLiveStatus } from "../../lib/runTimeline";
import type { RunDetail } from "../../../shared/types";
import { ChatHeader } from "./ChatHeader";
import { ComposerDock } from "./ComposerDock";
import { RightPanelToggle } from "./RightPanelToggle";
import { RunDetailsPanel } from "./RunDetailsPanel";
import { RunStatusLine } from "./RunStatusLine";
import { RunTimeline } from "./RunTimeline";
import { ScrollToEndButton } from "./ScrollToEndButton";
import { COLLAPSED_SIDEBAR_TITLEBAR_INSET_CLASS } from "./workspaceTitlebar";

export interface ThreadViewProps {
  run: RunDetail | null;
  draftProjectName?: string | null;
  onOpenGate(): void;
  composer: ReactNode;
  rightPanelOpen: boolean;
  onToggleRightPanel(): void;
  onResume(): void;
}

const FOLLOW_THRESHOLD_PX = 48;

export function ThreadView({
  run,
  draftProjectName = null,
  onOpenGate,
  composer,
  rightPanelOpen,
  onToggleRightPanel,
  onResume,
}: ThreadViewProps) {
  const now = useClock(run !== null && isLiveStatus(run.status));
  const [dock, setDock] = useState<HTMLDivElement | null>(null);
  const dockHeight = useElementHeight(dock);
  const detailsDocked = run !== null && rightPanelOpen;
  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden bg-background">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden" data-chat-column>
        <header
          data-chat-header
          className={cn(
            "relative bg-background [[data-panel-animations=true]_&]:motion-safe:transition-[padding-left] [[data-panel-animations=true]_&]:motion-safe:duration-(--panel-animation-duration) [[data-panel-animations=true]_&]:motion-safe:ease-out",
            "drag-region flex h-[var(--workspace-topbar-height)] min-h-[var(--workspace-topbar-height)] shrink-0 items-center px-3 sm:px-5",
            !detailsDocked && "wco:pr-(--workspace-native-controls-inset)",
            COLLAPSED_SIDEBAR_TITLEBAR_INSET_CLASS,
          )}
        >
          <ChatHeader
            run={run}
            draftProjectName={draftProjectName}
            rightPanelOpen={detailsDocked}
            onToggleRightPanel={onToggleRightPanel}
            onResume={onResume}
          />
        </header>
        <div className="relative flex min-h-0 min-w-0 flex-1">
          <div className="relative flex min-h-0 flex-1 flex-col bg-background">
            {run ? (
              <RunScroll
                key={run.id}
                run={run}
                bottomInset={dockHeight}
                onOpenGate={onOpenGate}
              />
            ) : (
              <NoRunPlaceholder bottomInset={dockHeight} />
            )}
          </div>
          <ComposerDock overlayRef={setDock}>
            {run ? <RunStatusLine run={run} now={now} onOpenGate={onOpenGate} /> : null}
            {composer}
          </ComposerDock>
        </div>
      </div>
      {run && detailsDocked ? (
        <DockedRunDetails run={run} now={now} onToggle={onToggleRightPanel} />
      ) : null}
    </div>
  );
}

function DockedRunDetails({
  run,
  now,
  onToggle,
}: {
  run: RunDetail;
  now: number;
  onToggle(): void;
}) {
  return (
    <aside
      className="relative flex h-full min-h-0 w-(--thread-details-panel-width) max-w-full min-w-0 shrink-0 flex-col self-stretch border-l border-border bg-background"
      data-thread-details-panel="docked"
    >
      <div className="drag-region flex h-[var(--workspace-topbar-height)] min-h-[var(--workspace-topbar-height)] shrink-0 items-center gap-1 pl-3 pr-3 wco:pr-(--workspace-native-controls-inset)">
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
          Run details
        </span>
        <RightPanelToggle pressed onToggle={onToggle} />
      </div>
      <div className="flex min-h-0 flex-1 flex-col p-2">
        <RunDetailsPanel run={run} now={now} />
      </div>
    </aside>
  );
}

function RunScroll({
  run,
  bottomInset,
  onOpenGate,
}: {
  run: RunDetail;
  bottomInset: number;
  onOpenGate(): void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const pinnedRef = useRef(true);
  const [pinned, setPinned] = useState(true);

  useLayoutEffect(() => {
    const node = scrollRef.current;
    if (node !== null && pinnedRef.current) node.scrollTop = node.scrollHeight;
  });

  function handleScroll() {
    const node = scrollRef.current;
    if (node === null) return;
    const atEnd = node.scrollHeight - node.scrollTop - node.clientHeight < FOLLOW_THRESHOLD_PX;
    pinnedRef.current = atEnd;
    setPinned(atEnd);
  }

  function scrollToEnd() {
    const node = scrollRef.current;
    if (node === null) return;
    pinnedRef.current = true;
    setPinned(true);
    node.scrollTop = node.scrollHeight;
  }

  return (
    <>
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="messages-timeline-scroll scrollbar-gutter-both h-full min-h-0 overflow-x-hidden overflow-y-auto overscroll-y-contain [overflow-anchor:none]"
        style={{ paddingBottom: bottomInset }}
      >
        <RunTimeline run={run} onOpenGate={onOpenGate} />
      </div>
      {pinned ? null : <ScrollToEndButton bottom={bottomInset + 4} onScrollToEnd={scrollToEnd} />}
    </>
  );
}

function NoRunPlaceholder({ bottomInset }: { bottomInset: number }) {
  return (
    <div
      className="flex h-full items-center justify-center ps-(--chat-lane-inset-start) pe-(--chat-lane-inset-end)"
      style={{ paddingBottom: bottomInset }}
    >
      <p className="text-sm text-muted-foreground">Pick a run to continue.</p>
    </div>
  );
}

function useClock(live: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!live) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [live]);
  return now;
}

function useElementHeight(element: HTMLElement | null): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (element === null) return;
    const observer = new ResizeObserver(() => setHeight(element.offsetHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return height;
}
