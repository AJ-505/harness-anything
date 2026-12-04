import type { ReactNode } from "react";
import { Shield } from "lucide-react";

import { InlineButton } from "~/components/ui/button";
import { runElapsed } from "../../lib/runTimeline";
import type { RunDetail } from "../../../shared/types";

export function RunStatusLine({
  run,
  now,
  onOpenGate,
}: {
  run: RunDetail;
  now: number;
  onOpenGate(): void;
}) {
  if (run.status === "awaiting_approval") {
    return (
      <StatusLine
        icon={<Shield className="size-3.5 shrink-0 text-warning" />}
        label="Waiting for your gate decision"
        action={{ label: "Open gate", onAction: onOpenGate }}
      />
    );
  }
  if (run.status === "running") {
    return (
      <StatusLine icon={null} label={`Working for ${runElapsed(run, now)}`} action={null} />
    );
  }
  return null;
}

function StatusLine({
  icon,
  label,
  action,
}: {
  icon: ReactNode;
  label: string;
  action: { label: string; onAction(): void } | null;
}) {
  return (
    <div
      data-chat-thread-status-line="true"
      className="mx-auto flex w-full min-w-0 max-w-(--chat-content-max-width) items-center gap-1.5 px-1 pb-2 text-muted-foreground text-xs [&_svg]:size-3.5 [&_svg]:shrink-0"
    >
      {icon}
      <span className="min-w-0 truncate">{label}</span>
      {action ? (
        <>
          <span aria-hidden="true">·</span>
          <InlineButton onClick={action.onAction}>{action.label}</InlineButton>
        </>
      ) : null}
    </div>
  );
}
