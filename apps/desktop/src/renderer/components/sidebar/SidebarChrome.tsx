import { ArrowLeftIcon, ArrowRightIcon, SettingsIcon } from "lucide-react";
import { memo } from "react";

import { Button } from "~/components/ui/button";
import {
  SidebarFooter,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarTrigger,
} from "~/components/ui/sidebar";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";

export interface SidebarHistoryProps {
  readonly canGoBack: boolean;
  readonly canGoForward: boolean;
  readonly onBack: () => void;
  readonly onForward: () => void;
}

function SidebarBrandMark() {
  return (
    <span className="inline-flex min-w-0 items-baseline gap-1 text-sm font-medium tracking-tight">
      Harnessify
    </span>
  );
}

function SidebarBrand() {
  return (
    <span
      aria-label="Harnessify home"
      className="relative z-10 ml-[var(--workspace-titlebar-content-left)] hidden h-7 w-fit min-w-0 shrink-0 items-center overflow-hidden rounded-md text-foreground outline-hidden ring-ring focus-visible:ring-2 focus-visible:ring-inset md:flex"
    >
      <SidebarBrandMark />
    </span>
  );
}

export function SidebarBrandWidthProbe({
  onWidthChange,
}: {
  onWidthChange: (width: number) => void;
}) {
  const observeWidth = (probe: HTMLDivElement | null) => {
    if (probe === null) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) onWidthChange(entry.borderBoxSize[0]?.inlineSize ?? probe.offsetWidth);
    });
    observer.observe(probe);
    return () => observer.disconnect();
  };

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none invisible fixed top-0 left-0 flex w-max border-r border-transparent pr-3"
      ref={observeWidth}
    >
      <div className="ml-[var(--workspace-titlebar-content-left)] flex gap-1">
        <SidebarBrandMark />
        <div className="w-[calc(2*var(--workspace-titlebar-control-size))]" />
      </div>
    </div>
  );
}

function HistoryNavigationButton({
  direction,
  enabled,
  onClick,
}: {
  direction: "back" | "forward";
  enabled: boolean;
  onClick: () => void;
}) {
  const label = direction === "back" ? "Go back" : "Go forward";
  const Icon = direction === "back" ? ArrowLeftIcon : ArrowRightIcon;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label={label}
            className="[-webkit-app-region:no-drag]"
            disabled={!enabled}
            onClick={onClick}
            size="icon-sm"
            variant="ghost"
          />
        }
      >
        <Icon className="size-3.5" />
      </TooltipTrigger>
      <TooltipPopup side="bottom">{label}</TooltipPopup>
    </Tooltip>
  );
}

export function SidebarChromeHeader({
  history,
}: {
  history: SidebarHistoryProps | null;
}) {
  return (
    <div className="relative flex h-[var(--workspace-topbar-height)] shrink-0 flex-row items-center gap-2 pr-3 drag-region">
      <div className="relative top-[calc(var(--workspace-controls-top)-env(safe-area-inset-top))] z-10 ml-[calc(var(--workspace-controls-left)+1px-env(safe-area-inset-left))] flex shrink-0 items-center md:hidden">
        <SidebarTrigger variant="ghost" className="relative top-auto translate-y-0" aria-label="Toggle main sidebar" />
      </div>
      <div className="relative z-10 flex h-8 min-w-0 flex-1 flex-wrap content-start items-center gap-x-2 overflow-hidden py-0.5">
        <div className="flex shrink-0 items-center gap-1">
          <SidebarBrand />
          {history ? (
            <div className="hidden items-center md:flex">
              <HistoryNavigationButton
                direction="back"
                enabled={history.canGoBack}
                onClick={history.onBack}
              />
              <HistoryNavigationButton
                direction="forward"
                enabled={history.canGoForward}
                onClick={history.onForward}
              />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export const SidebarChromeFooter = memo(function SidebarChromeFooter({
  activeView,
  onOpenSettings,
}: {
  activeView: "runs" | "settings";
  onOpenSettings: () => void;
}) {
  return (
    <SidebarFooter>
      <SidebarMenu className="flex-row items-center">
        <SidebarMenuItem className="shrink-0">
          <Tooltip>
            <TooltipTrigger
              render={
                <SidebarMenuButton
                  aria-label="Settings"
                  isActive={activeView === "settings"}
                  onClick={onOpenSettings}
                  size="icon"
                >
                  <SettingsIcon />
                </SidebarMenuButton>
              }
            />
            <TooltipPopup side="top">Settings</TooltipPopup>
          </Tooltip>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarFooter>
  );
});
