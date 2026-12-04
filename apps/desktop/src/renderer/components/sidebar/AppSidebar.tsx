import { PlusIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { SidebarContent, SidebarGroup } from "~/components/ui/sidebar";
import { TooltipProvider } from "~/components/ui/tooltip";
import { useStoredBoolean } from "~/hooks/useLocalStorage";
import { cn } from "~/lib/utils";
import {
  filterRunsByQuery,
  partitionRunsForSidebar,
  type RunSortOrder,
  type RunSidebarSections,
} from "../../lib/runGrouping";
import type { RunSummary } from "../../../shared/types";
import { SidebarChromeFooter, SidebarChromeHeader, type SidebarHistoryProps } from "./SidebarChrome";
import { SidebarSectionHeader } from "./SidebarListMarkers";
import {
  RUN_SEARCH_RESULTS_ID,
  runSearchResultId,
  SidebarThreadHeader,
} from "./SidebarThreadHeader";
import { SidebarRunCard, SidebarRunSlimRow, SidebarSearchResultRow } from "./SidebarThreadRow";

const SETTLED_SHELF_EXPANDED_KEY = "harnessify:sidebar:settled-expanded";
const WORKING_SHELF_EXPANDED_KEY = "harnessify:sidebar:working-expanded";

export interface AppSidebarProps {
  runs: readonly RunSummary[];
  selectedRunId: string | null;
  activeView: "runs" | "settings";
  onSelectRun: (runId: string) => void;
  onNewRun: (repoDir: string | null) => void;
  onOpenSettings: () => void;
  onOpenSearch: () => void;
  canGoBack?: boolean;
  canGoForward?: boolean;
  onBack?: () => void;
  onForward?: () => void;
  onAddProject?: () => void;
}

function useNowMinute(): number {
  const [nowMs, setNowMs] = useState(Date.now);
  useEffect(() => {
    const interval = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(interval);
  }, []);
  return nowMs;
}

function visibleShelfRuns(
  runs: readonly RunSummary[],
  expanded: boolean,
  selectedRunId: string | null,
): readonly RunSummary[] {
  return expanded ? runs : runs.filter((run) => run.id === selectedRunId);
}

function RunList({
  sections,
  selectedRunId,
  nowMs,
  workingExpanded,
  settledExpanded,
  onToggleWorking,
  onToggleSettled,
  onSelectRun,
}: {
  sections: RunSidebarSections;
  selectedRunId: string | null;
  nowMs: number;
  workingExpanded: boolean;
  settledExpanded: boolean;
  onToggleWorking: () => void;
  onToggleSettled: () => void;
  onSelectRun: (runId: string) => void;
}) {
  const hasWorking = sections.working.length > 0;
  return (
    <ul role="presentation" className="relative flex flex-1 flex-col gap-px">
      {sections.active.map((run) => (
        <SidebarRunCard
          key={run.id}
          run={run}
          isActive={run.id === selectedRunId}
          nowMs={nowMs}
          onSelect={onSelectRun}
        />
      ))}
      {hasWorking ? (
        <>
          <SidebarSectionHeader
            shelf="working"
            className="mt-auto"
            label="Working"
            count={sections.working.length}
            expanded={workingExpanded}
            onToggle={onToggleWorking}
          />
          {visibleShelfRuns(sections.working, workingExpanded, selectedRunId).map((run) => (
            <SidebarRunCard
              key={run.id}
              run={run}
              isActive={run.id === selectedRunId}
              nowMs={nowMs}
              navigationParent="shelf:working"
              onSelect={onSelectRun}
            />
          ))}
        </>
      ) : null}
      <SidebarSectionHeader
        shelf="settled"
        className={cn(!hasWorking && "mt-auto")}
        label="Settled"
        count={sections.settled.length}
        expanded={settledExpanded}
        onToggle={onToggleSettled}
      />
      {visibleShelfRuns(sections.settled, settledExpanded, selectedRunId).map((run) => (
        <SidebarRunSlimRow
          key={run.id}
          run={run}
          isActive={run.id === selectedRunId}
          nowMs={nowMs}
          navigationParent="shelf:settled"
          onSelect={onSelectRun}
        />
      ))}
    </ul>
  );
}

function RunSearchResults({
  results,
  highlightedIndex,
  selectedRunId,
  nowMs,
  onHighlight,
  onSelectRun,
  onOpenSearch,
}: {
  results: readonly RunSummary[];
  highlightedIndex: number;
  selectedRunId: string | null;
  nowMs: number;
  onHighlight: (index: number) => void;
  onSelectRun: (runId: string) => void;
  onOpenSearch: () => void;
}) {
  if (results.length === 0) {
    return (
      <>
        <p role="status" className="px-2 py-6 text-center text-xs text-sidebar-muted-foreground">
          No runs found
        </p>
        <button
          type="button"
          aria-label="Search run contents"
          onClick={onOpenSearch}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-sidebar-border px-2.5 py-1 text-2xs font-medium text-sidebar-muted-foreground transition-colors hover:bg-sidebar-row-hover hover:text-sidebar-foreground"
        >
          Search run contents
        </button>
      </>
    );
  }
  return (
    <ul
      id={RUN_SEARCH_RESULTS_ID}
      role="listbox"
      aria-label="Run search results"
      className="flex flex-col gap-px"
    >
      {results.map((run, index) => (
        <SidebarSearchResultRow
          key={run.id}
          run={run}
          nowMs={nowMs}
          isHighlighted={index === highlightedIndex}
          isActive={run.id === selectedRunId}
          resultId={runSearchResultId(index)}
          onHighlight={() => onHighlight(index)}
          onSelect={onSelectRun}
        />
      ))}
    </ul>
  );
}

function NoProjectsState({ onAddProject }: { onAddProject: (() => void) | null }) {
  return (
    <div className="flex flex-col items-center gap-2 px-2 py-6 text-center text-xs text-muted-foreground/60">
      <span>No projects yet</span>
      {onAddProject ? (
        <button
          type="button"
          onClick={onAddProject}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-sidebar-border px-2.5 py-1 text-2xs font-medium text-sidebar-muted-foreground transition-colors hover:bg-sidebar-row-hover hover:text-sidebar-foreground"
        >
          <PlusIcon className="-mx-0.5 size-3" />
          Add project
        </button>
      ) : null}
    </div>
  );
}

export function AppSidebar({
  runs,
  selectedRunId,
  activeView,
  onSelectRun,
  onNewRun,
  onOpenSettings,
  onOpenSearch,
  canGoBack = false,
  canGoForward = false,
  onBack,
  onForward,
  onAddProject,
}: AppSidebarProps) {
  const nowMs = useNowMinute();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [sortOrder, setSortOrder] = useState<RunSortOrder>("updated_at");
  const [workingExpanded, setWorkingExpanded] = useStoredBoolean(WORKING_SHELF_EXPANDED_KEY, false);
  const [settledExpanded, setSettledExpanded] = useStoredBoolean(SETTLED_SHELF_EXPANDED_KEY, false);
  const sections = useMemo(() => partitionRunsForSidebar(runs, sortOrder), [runs, sortOrder]);
  const searchResults = useMemo(() => filterRunsByQuery(runs, searchQuery), [runs, searchQuery]);
  const isSearching = searchQuery.length > 0;
  const history: SidebarHistoryProps | null =
    onBack && onForward ? { canGoBack, canGoForward, onBack, onForward } : null;

  const changeSearchQuery = (value: string) => {
    setSearchQuery(value);
    setHighlightedIndex(0);
  };

  const selectSearchResult = (runId: string) => {
    onSelectRun(runId);
    changeSearchQuery("");
  };

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const lastIndex = searchResults.length - 1;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setHighlightedIndex(Math.max(0, Math.min(highlightedIndex + 1, lastIndex)));
        return;
      case "ArrowUp":
        event.preventDefault();
        setHighlightedIndex(Math.max(0, highlightedIndex - 1));
        return;
      case "Enter": {
        const highlighted = searchResults[highlightedIndex];
        if (highlighted === undefined) return;
        event.preventDefault();
        selectSearchResult(highlighted.id);
        return;
      }
      case "Escape":
        event.preventDefault();
        changeSearchQuery("");
        return;
    }
  };

  const renderBody = () => {
    if (isSearching) {
      return (
        <RunSearchResults
          results={searchResults}
          highlightedIndex={highlightedIndex}
          selectedRunId={selectedRunId}
          nowMs={nowMs}
          onHighlight={setHighlightedIndex}
          onSelectRun={selectSearchResult}
          onOpenSearch={onOpenSearch}
        />
      );
    }
    if (runs.length === 0) return <NoProjectsState onAddProject={onAddProject ?? null} />;
    return (
      <RunList
        sections={sections}
        selectedRunId={selectedRunId}
        nowMs={nowMs}
        workingExpanded={workingExpanded}
        settledExpanded={settledExpanded}
        onToggleWorking={() => setWorkingExpanded(!workingExpanded)}
        onToggleSettled={() => setSettledExpanded(!settledExpanded)}
        onSelectRun={onSelectRun}
      />
    );
  };

  return (
    <TooltipProvider delay={150} closeDelay={0} timeout={400}>
      <SidebarChromeHeader history={history} />
      <SidebarContent
        className="min-h-full"
        fixedHeader={
          <SidebarGroup className="z-[1]">
            <SidebarThreadHeader
              hasProjects={runs.length > 0}
              sortOrder={sortOrder}
              onSortOrderChange={setSortOrder}
              onAddProject={onAddProject ?? null}
              onNewRun={() => onNewRun(null)}
              searchInputRef={searchInputRef}
              searchQuery={searchQuery}
              onSearchQueryChange={changeSearchQuery}
              onSearchKeyDown={handleSearchKeyDown}
              isSearching={isSearching}
              searchResultCount={searchResults.length}
              activeSearchResultIndex={highlightedIndex}
              onClearSearch={() => changeSearchQuery("")}
            />
          </SidebarGroup>
        }
      >
        <SidebarGroup className="flex-1" role="presentation">
          {renderBody()}
        </SidebarGroup>
      </SidebarContent>
      <SidebarChromeFooter activeView={activeView} onOpenSettings={onOpenSettings} />
    </TooltipProvider>
  );
}
