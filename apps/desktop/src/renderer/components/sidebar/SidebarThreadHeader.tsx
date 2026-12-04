import { FolderPlusIcon, ListFilterIcon, SearchIcon, SquarePenIcon, XIcon } from "lucide-react";
import type { ComponentProps, KeyboardEvent, ReactNode, RefObject } from "react";

import { Button } from "~/components/ui/button";
import {
  Menu,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuRadioItemIndicator,
  MenuTrigger,
} from "~/components/ui/menu";
import { SidebarInput, SidebarMenuButton } from "~/components/ui/sidebar";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import { cn } from "~/lib/utils";
import type { RunSortOrder } from "../../lib/runGrouping";

export const RUN_SEARCH_RESULTS_ID = "sidebar-run-search-results";

export const runSearchResultId = (index: number) => `sidebar-run-search-result-${index}`;

const SORT_ORDER_LABEL = {
  updated_at: "Last updated",
  created_at: "Created at",
} as const satisfies Record<RunSortOrder, string>;

interface SidebarThreadHeaderProps {
  hasProjects: boolean;
  sortOrder: RunSortOrder;
  onSortOrderChange: (order: RunSortOrder) => void;
  onAddProject: (() => void) | null;
  onNewRun: () => void;
  searchInputRef: RefObject<HTMLInputElement | null>;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  onSearchKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  isSearching: boolean;
  searchResultCount: number;
  activeSearchResultIndex: number;
  onClearSearch: () => void;
}

export function SidebarThreadHeader({
  hasProjects,
  sortOrder,
  onSortOrderChange,
  onAddProject,
  onNewRun,
  searchInputRef,
  searchQuery,
  onSearchQueryChange,
  onSearchKeyDown,
  isSearching,
  searchResultCount,
  activeSearchResultIndex,
  onClearSearch,
}: SidebarThreadHeaderProps) {
  const resultsVisible = isSearching && searchResultCount > 0;
  const activeResultExists = resultsVisible && activeSearchResultIndex < searchResultCount;

  return (
    <div className="flex items-center gap-1">
      <div className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium text-sidebar-muted-foreground hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-within:bg-sidebar-row-hover focus-within:text-sidebar-foreground focus-within:ring-1 focus-within:ring-inset focus-within:ring-ring/70">
        <SearchIcon className="size-4 shrink-0 text-(--sidebar-icon-color)" />
        <SidebarInput
          ref={searchInputRef}
          nativeInput
          type="search"
          value={searchQuery}
          onChange={(event) => onSearchQueryChange(event.currentTarget.value)}
          onKeyDown={onSearchKeyDown}
          placeholder="Search"
          aria-label="Search runs"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={resultsVisible}
          aria-controls={resultsVisible ? RUN_SEARCH_RESULTS_ID : undefined}
          aria-activedescendant={
            activeResultExists ? runSearchResultId(activeSearchResultIndex) : undefined
          }
          className="min-w-0 flex-1"
        />
        {isSearching ? (
          <Button
            type="button"
            size="icon-micro"
            variant="ghost-muted"
            className="shrink-0"
            aria-label="Clear run search"
            onClick={() => {
              onClearSearch();
              searchInputRef.current?.focus();
            }}
          >
            <XIcon className="size-3" />
          </Button>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center">
        {hasProjects ? (
          <>
            <SidebarSortMenu sortOrder={sortOrder} onSortOrderChange={onSortOrderChange} />
            {onAddProject ? (
              <SidebarHeaderIconButton label="Add project" onClick={onAddProject}>
                <FolderPlusIcon />
              </SidebarHeaderIconButton>
            ) : null}
          </>
        ) : null}
        <SidebarHeaderIconButton label="New run" onClick={onNewRun}>
          <SquarePenIcon />
        </SidebarHeaderIconButton>
      </div>
    </div>
  );
}

function SidebarSortMenu({
  sortOrder,
  onSortOrderChange,
}: {
  sortOrder: RunSortOrder;
  onSortOrderChange: (order: RunSortOrder) => void;
}) {
  return (
    <Menu>
      <MenuTrigger render={<SidebarHeaderIconButton label="Sort runs" />}>
        <ListFilterIcon className="size-4" />
      </MenuTrigger>
      <MenuPopup align="start" className="w-44">
        <MenuRadioGroup
          value={sortOrder}
          onValueChange={(value) => onSortOrderChange(value as RunSortOrder)}
        >
          {(Object.keys(SORT_ORDER_LABEL) as RunSortOrder[]).map((order) => (
            <MenuRadioItem key={order} value={order}>
              <MenuRadioItemIndicator />
              {SORT_ORDER_LABEL[order]}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuPopup>
    </Menu>
  );
}

export function SidebarHeaderIconButton({
  label,
  tooltip = label,
  className,
  children,
  ...rest
}: {
  label: string;
  tooltip?: ReactNode;
  className?: string | undefined;
  children?: ReactNode;
} & Omit<
  ComponentProps<typeof SidebarMenuButton>,
  "children" | "className" | "tooltip" | "isActive" | "aria-label"
>) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <SidebarMenuButton
            size="icon"
            type="button"
            aria-label={label}
            {...rest}
            className={cn("relative size-7 shrink-0", className)}
          />
        }
      >
        {children}
        <span
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-1/2 size-[max(100%,3rem)] -translate-1/2 pointer-fine:hidden"
        />
      </TooltipTrigger>
      <TooltipPopup side="top">{tooltip}</TooltipPopup>
    </Tooltip>
  );
}
