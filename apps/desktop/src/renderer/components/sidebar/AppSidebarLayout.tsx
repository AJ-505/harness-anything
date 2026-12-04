import type { CSSProperties, ReactNode } from "react";
import { useState, useSyncExternalStore } from "react";

import { Sidebar, SidebarProvider, SidebarRail, SidebarTrigger } from "~/components/ui/sidebar";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import { reportRecoverableError } from "~/lib/reportRecoverableError";
import { isMacPlatform } from "~/lib/utils";
import { SidebarBrandWidthProbe } from "./SidebarChrome";
import {
  clampThreadSidebarWidth,
  resolveInitialThreadSidebarWidth,
  resolveThreadSidebarMaximumWidth,
  resolveThreadSidebarMinimumWidth,
  THREAD_MAIN_CONTENT_MIN_WIDTH,
  THREAD_SIDEBAR_WIDTH_STORAGE_KEY,
} from "./threadSidebarWidth";

const MACOS_TRAFFIC_LIGHTS_LEFT_INSET = "var(--desktop-window-controls-inset, 90px)";

function subscribeToViewportWidth(onChange: () => void): () => void {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
}

function readViewportWidth(): number {
  return window.innerWidth;
}

function readStoredSidebarWidth(): number | null {
  const raw = window.localStorage.getItem(THREAD_SIDEBAR_WIDTH_STORAGE_KEY);
  if (raw === null) return null;
  const width: unknown = JSON.parse(raw);
  return typeof width === "number" && Number.isFinite(width) ? width : null;
}

function readInitialSidebarWidth(): number {
  try {
    return resolveInitialThreadSidebarWidth(readStoredSidebarWidth(), window.innerWidth);
  } catch (error) {
    reportRecoverableError("Could not read persisted thread sidebar width.", error);
    return resolveInitialThreadSidebarWidth(null, window.innerWidth);
  }
}

function clearStoredSidebarWidth() {
  try {
    window.localStorage.removeItem(THREAD_SIDEBAR_WIDTH_STORAGE_KEY);
  } catch (error) {
    reportRecoverableError("Could not clear persisted thread sidebar width.", error);
  }
}

function SidebarControl() {
  return (
    <div
      className="pointer-events-none fixed left-[var(--workspace-controls-left)] top-[var(--workspace-controls-top)] z-50 ml-px flex h-[var(--workspace-topbar-height)] items-center"
      data-sidebar-control=""
    >
      <Tooltip>
        <TooltipTrigger
          render={
            <SidebarTrigger
              variant="ghost"
              className="pointer-events-auto"
              aria-label="Toggle main sidebar"
            />
          }
        />
        <TooltipPopup side="bottom">Toggle main sidebar</TooltipPopup>
      </Tooltip>
    </div>
  );
}

export function AppSidebarLayout({
  sidebar,
  children,
}: {
  sidebar: ReactNode;
  children: ReactNode;
}) {
  const [sidebarWidth, setSidebarWidth] = useState(readInitialSidebarWidth);
  const viewportWidth = useSyncExternalStore(subscribeToViewportWidth, readViewportWidth);
  const [brandWidth, setBrandWidth] = useState(0);
  const sidebarMinimumWidth = resolveThreadSidebarMinimumWidth(brandWidth);
  const sidebarMaximumWidth = resolveThreadSidebarMaximumWidth(viewportWidth, sidebarMinimumWidth);
  const resetSidebarWidth = () => {
    clearStoredSidebarWidth();
    setSidebarWidth(resolveInitialThreadSidebarWidth(null, viewportWidth));
  };
  const isMacosDesktop = isMacPlatform(navigator.platform);
  const windowControlsInsetStyle = (
    isMacosDesktop ? { "--workspace-controls-left": MACOS_TRAFFIC_LIGHTS_LEFT_INSET } : {}
  ) as CSSProperties;
  const sidebarProviderStyle = {
    "--sidebar-width": `${clampThreadSidebarWidth(sidebarWidth, sidebarMinimumWidth, sidebarMaximumWidth)}px`,
    ...windowControlsInsetStyle,
  } as CSSProperties;

  return (
    <SidebarProvider className="h-dvh! min-h-0!" defaultOpen style={sidebarProviderStyle}>
      <SidebarBrandWidthProbe onWidthChange={setBrandWidth} />
      <Sidebar
        side="left"
        collapsible="offcanvas"
        data-app-sidebar=""
        role="navigation"
        aria-label="Runs"
        resizable={{
          maxWidth: sidebarMaximumWidth,
          minWidth: sidebarMinimumWidth,
          shouldAcceptWidth: ({ currentWidth, nextWidth, wrapper }) =>
            nextWidth <= currentWidth ||
            wrapper.clientWidth - nextWidth >= THREAD_MAIN_CONTENT_MIN_WIDTH,
          storageKey: THREAD_SIDEBAR_WIDTH_STORAGE_KEY,
          onResize: setSidebarWidth,
        }}
        style={windowControlsInsetStyle}
      >
        {sidebar}
        <SidebarRail onDoubleClick={resetSidebarWidth} />
      </Sidebar>
      {children}
      <SidebarControl />
    </SidebarProvider>
  );
}
