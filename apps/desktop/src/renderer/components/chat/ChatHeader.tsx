import { Button } from "~/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import { deriveProjectIdentity } from "~/lib/projectIdentity";
import { cn } from "~/lib/utils";
import { isResumable, repoName } from "../../lib/runTimeline";
import type { RunDetail, RunSummary } from "../../../shared/types";
import { ProjectMonogram } from "./ProjectMonogram";
import { RightPanelToggle } from "./RightPanelToggle";
import {
  WorkspaceBreadcrumb,
  WorkspaceBreadcrumbItem,
  WorkspaceBreadcrumbSeparator,
  WorkspaceBreadcrumbText,
} from "./WorkspaceBreadcrumb";

const NEW_THREAD_TITLE = "New thread";

export interface ChatHeaderProps {
  run: RunDetail | RunSummary | null;
  draftProjectName?: string | null;
  rightPanelOpen: boolean;
  onToggleRightPanel?(): void;
  onResume?(): void;
}

export function ChatHeader({
  run,
  draftProjectName = null,
  rightPanelOpen,
  onToggleRightPanel,
  onResume,
}: ChatHeaderProps) {
  const project = run ? repoName(run.repoDir) : (draftProjectName ?? "");
  const title = run?.title ?? NEW_THREAD_TITLE;
  const identity = deriveProjectIdentity(project);
  const showsFloatingToggle = !rightPanelOpen && onToggleRightPanel !== undefined;
  return (
    <>
      <div
        className={cn(
          "flex min-w-0 flex-1 items-center gap-2 sm:gap-3",
          showsFloatingToggle ? "pr-24" : "pr-10",
        )}
      >
        <WorkspaceBreadcrumb
          ariaLabel="Thread breadcrumb"
          className="flex-1 overflow-clip [overflow-clip-margin:2px]"
        >
          {project === "" ? null : (
            <>
              <WorkspaceBreadcrumbItem className="shrink">
                <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-sm text-muted-foreground">
                  <ProjectMonogram
                    text={identity.monogram}
                    color={identity.color}
                    className="size-3.5"
                  />
                  <WorkspaceBreadcrumbText className="max-w-40">{project}</WorkspaceBreadcrumbText>
                </span>
              </WorkspaceBreadcrumbItem>
              <WorkspaceBreadcrumbSeparator>
                <WorkspaceBreadcrumbText>/</WorkspaceBreadcrumbText>
              </WorkspaceBreadcrumbSeparator>
            </>
          )}
          <WorkspaceBreadcrumbItem current className="min-w-10 flex-1">
            <h2 className="min-w-0 flex-1" dir="auto">
              <Tooltip>
                <TooltipTrigger render={<span className="block min-w-0" />}>
                  <WorkspaceBreadcrumbText>{title}</WorkspaceBreadcrumbText>
                </TooltipTrigger>
                <TooltipPopup side="top">{title}</TooltipPopup>
              </Tooltip>
            </h2>
          </WorkspaceBreadcrumbItem>
        </WorkspaceBreadcrumb>
        {run && onResume && isResumable(run.status) ? (
          <Button size="sm" variant="outline" onClick={onResume}>
            Resume
          </Button>
        ) : null}
      </div>
      {showsFloatingToggle ? (
        <div
          className="pointer-events-none fixed top-[var(--workspace-controls-top)] right-[var(--workspace-controls-right)] z-50 mr-px flex h-[var(--workspace-topbar-height)] items-center gap-1 [-webkit-app-region:no-drag]"
          data-workspace-titlebar-controls
        >
          <div className="pointer-events-auto flex h-full items-center">
            <RightPanelToggle pressed={false} onToggle={onToggleRightPanel} />
          </div>
        </div>
      ) : null}
    </>
  );
}
