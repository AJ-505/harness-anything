import { useId, type ReactNode } from "react";

import { ScrollArea } from "~/components/ui/scroll-area";
import { withOccurrenceKeys } from "~/lib/occurrenceKeys";
import { cn } from "~/lib/utils";
import {
  STAGES,
  formatBytes,
  formatTokens,
  formatUsd,
  repoName,
  runElapsed,
  stageLabel,
  stageNumber,
  stageStateOf,
} from "../../lib/runTimeline";
import type { RunDetail, StageState } from "../../../shared/types";

type Tone = "default" | "success" | "error" | "muted";

const VALUE_TONE: Record<Tone, string> = {
  default: "text-foreground/80",
  success: "text-success-foreground",
  error: "text-error-foreground",
  muted: "text-muted-foreground",
};

const STAGE_STATE_LABEL: Record<StageState, string> = {
  pending: "Pending",
  active: "Active",
  done: "Done",
  blocked: "Waiting",
  skipped: "Skipped",
  failed: "Failed",
};

const GOOD_VERDICTS: ReadonlySet<string> = new Set(["passed", "approved"]);
const BAD_VERDICTS: ReadonlySet<string> = new Set(["failed", "rejected"]);

function verdictTone(value: string): Tone {
  if (GOOD_VERDICTS.has(value)) return "success";
  if (BAD_VERDICTS.has(value)) return "error";
  return "muted";
}

export function RunDetailsPanel({ run, now }: { run: RunDetail; now: number }) {
  return (
    <div
      className="dropdown-glass isolate contain-paint grid max-h-full grid-rows-[minmax(0,1fr)] overflow-hidden rounded-2xl"
      data-thread-details-card
    >
      <ScrollArea scrollFade className="min-h-0">
        <DetailsSection title="Workspace">
          <DetailsRow label="Folder" value={repoName(run.repoDir)} />
          <DetailsRow label="Branch" value={run.branch ?? "Not recorded"} />
        </DetailsSection>
        <DetailsSection title="Stages">
          {STAGES.map((stage) => (
            <DetailsRow
              key={stage}
              label={`${stageNumber(stage)} ${stageLabel(stage)}`}
              value={STAGE_STATE_LABEL[stageStateOf(stage, run.stage, run.status)]}
            />
          ))}
        </DetailsSection>
        <DetailsSection title="Verification">
          <DetailsRow
            label="Tests"
            value={run.verification.tests}
            tone={verdictTone(run.verification.tests)}
          />
          <DetailsRow
            label="Typecheck"
            value={run.verification.typecheck}
            tone={verdictTone(run.verification.typecheck)}
          />
          <DetailsRow
            label="Review"
            value={run.verification.reviewVerdict}
            tone={verdictTone(run.verification.reviewVerdict)}
          />
        </DetailsSection>
        <DetailsSection title="Artifacts">
          {run.artifacts.length === 0 ? <DetailsEmpty>None recorded</DetailsEmpty> : null}
          {run.artifacts.map((artifact) => (
            <DetailsRow key={artifact.path} label={artifact.title} value={formatBytes(artifact.bytes)} />
          ))}
        </DetailsSection>
        <DetailsSection title="Seats">
          {run.seats.length === 0 ? <DetailsEmpty>None recorded</DetailsEmpty> : null}
          {withOccurrenceKeys(run.seats, (seat) => `${seat.role}:${seat.provider}`).map(({ key, item: seat }) => (
            <DetailsRow
              key={key}
              label={seat.role}
              value={seat.model ? `${seat.provider} · ${seat.model}` : seat.provider}
            />
          ))}
        </DetailsSection>
        <DetailsSection title="Usage">
          <DetailsRow label="Elapsed" value={runElapsed(run, now)} />
          <DetailsRow label="Events" value={String(run.eventCount)} />
          <DetailsRow label="Cost" value={formatUsd(run.costUsd)} />
          <DetailsRow label="Tokens" value={formatTokens(run.tokens)} />
        </DetailsSection>
      </ScrollArea>
    </div>
  );
}

function DetailsSection({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="px-2 pt-2 pb-2.5 has-[>div:last-child:empty]:hidden border-border/65 [section:not(:has(>div:last-child:empty))~&]:border-t"
    >
      <div className="mb-1 flex min-h-8 min-w-0 items-center justify-between gap-2 px-2.5">
        <h3
          id={headingId}
          className="min-w-0 truncate text-2xs font-medium text-muted-foreground select-none"
        >
          {title}
        </h3>
      </div>
      <div className="grid grid-cols-[auto_minmax(3rem,1fr)_auto] gap-x-3 text-xs">{children}</div>
    </section>
  );
}

function DetailsRow({ label, value, tone = "default" }: { label: string; value: string; tone?: Tone }) {
  return (
    <div className="col-span-3 grid h-6 cursor-default grid-cols-subgrid items-center rounded-lg px-2.5 outline-none hover:bg-black/[0.035] dark:hover:bg-white/[0.08]">
      <span className="max-w-28 truncate text-muted-foreground">{label}</span>
      <span className={cn("col-span-2 truncate text-end font-medium tabular-nums", VALUE_TONE[tone])}>
        {value}
      </span>
    </div>
  );
}

function DetailsEmpty({ children }: { children: ReactNode }) {
  return <p className="col-span-3 px-2.5 text-muted-foreground">{children}</p>;
}
