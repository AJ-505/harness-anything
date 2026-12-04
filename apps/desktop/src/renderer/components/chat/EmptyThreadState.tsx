import type { ReactNode } from "react";

import { InlineButton } from "~/components/ui/button";
import { SidebarInset } from "~/components/ui/sidebar";
import { cn } from "~/lib/utils";
import { ChatHeader } from "./ChatHeader";
import { DraftHeroProjectHeading } from "./DraftHeroProjectHeading";
import { COLLAPSED_SIDEBAR_TITLEBAR_INSET_CLASS } from "./workspaceTitlebar";

export interface EmptyThreadStateProps {
  repoName: string | null;
  onClearProject(): void;
  composer: ReactNode;
}

export function EmptyThreadState({ repoName, onClearProject, composer }: EmptyThreadStateProps) {
  return (
    <SidebarInset className="h-dvh min-h-0 overflow-hidden overscroll-y-none">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden bg-background">
        <header
          data-chat-header
          className={cn(
            "relative bg-background [[data-panel-animations=true]_&]:motion-safe:transition-[padding-left] [[data-panel-animations=true]_&]:motion-safe:duration-(--panel-animation-duration) [[data-panel-animations=true]_&]:motion-safe:ease-out",
            "drag-region flex h-[var(--workspace-topbar-height)] min-h-[var(--workspace-topbar-height)] shrink-0 items-center px-3 sm:px-5",
            "wco:pr-(--workspace-native-controls-inset)",
            COLLAPSED_SIDEBAR_TITLEBAR_INSET_CLASS,
          )}
        >
          <ChatHeader run={null} draftProjectName={repoName} rightPanelOpen={false} />
        </header>
        <div className="relative flex min-h-0 min-w-0 flex-1">
          <div
            data-chat-composer-overlay="true"
            className="pointer-events-none absolute inset-0 z-20 flex items-center [@media(max-height:34rem)]:items-end"
          >
            <div className="chat-composer-lane w-full">
              <div
                data-chat-composer-stack="true"
                className="group/composer-stack pointer-events-auto relative z-10 mx-auto w-full max-w-(--chat-content-max-width)"
              >
                <div className="absolute inset-x-0 bottom-full">
                  <div className="pb-4 group-has-data-[composer-shoulder-tab]/composer-stack:pb-0">
                    <DraftHero repoName={repoName} onClearProject={onClearProject} />
                  </div>
                </div>
                <div className="relative z-10">{composer}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </SidebarInset>
  );
}

function DraftHero({
  repoName,
  onClearProject,
}: {
  repoName: string | null;
  onClearProject(): void;
}) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col items-center">
      {repoName === null ? (
        <h1 className="w-full text-center font-normal text-2xl text-foreground tracking-tight sm:text-3xl">
          What should we work on?
        </h1>
      ) : (
        <DraftHeroProjectHeading projectName={repoName}>
          <span className="block min-w-0 truncate text-left">{repoName}</span>
        </DraftHeroProjectHeading>
      )}
      <p className="mt-2 flex h-6 w-full items-center justify-center text-sm">
        {repoName === null ? null : (
          <InlineButton tone="muted" className="pointer-events-auto" onClick={onClearProject}>
            or start without a project
          </InlineButton>
        )}
      </p>
    </div>
  );
}
