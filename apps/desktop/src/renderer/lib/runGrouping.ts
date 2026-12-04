import type { RunStatus, RunSummary } from "../../shared/types";

export type RunIndicatorTone = "working" | "input" | "done" | "failed";

export type RunSidebarSection = "working" | "active" | "settled";

export type RunSortOrder = "updated_at" | "created_at";

export interface RunSidebarSections {
  readonly working: readonly RunSummary[];
  readonly active: readonly RunSummary[];
  readonly settled: readonly RunSummary[];
}

export function sidebarRunTimestamp(run: RunSummary): string | null {
  return run.lastEventAt ?? run.startedAt;
}

function sortableMs(iso: string | null): number {
  if (iso === null) return Number.NEGATIVE_INFINITY;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : Number.NEGATIVE_INFINITY;
}

function compareDescending<T extends string | number>(left: T, right: T): number {
  if (left === right) return 0;
  return left < right ? 1 : -1;
}

function sortKeyMs(run: RunSummary, order: RunSortOrder): number {
  return sortableMs(order === "created_at" ? run.startedAt : sidebarRunTimestamp(run));
}

export function sortRunsForSidebar(
  runs: readonly RunSummary[],
  order: RunSortOrder = "updated_at",
): RunSummary[] {
  return runs
    .map((run) => ({ run, timestamp: sortKeyMs(run, order) }))
    .toSorted(
      (left, right) =>
        compareDescending(left.timestamp, right.timestamp) ||
        compareDescending(left.run.id, right.run.id),
    )
    .map(({ run }) => run);
}

export function repoLabel(repoDir: string): string {
  const segments = repoDir.split(/[\\/]+/).filter((segment) => segment.length > 0);
  return segments.at(-1) ?? repoDir;
}

export function resolveRunSidebarSection(status: RunStatus): RunSidebarSection {
  switch (status) {
    case "running":
      return "working";
    case "completed":
    case "failed":
    case "cancelled":
      return "settled";
    case "awaiting_approval":
    case "stale":
    case "unknown":
      return "active";
  }
}

export function partitionRunsForSidebar(
  runs: readonly RunSummary[],
  order: RunSortOrder,
): RunSidebarSections {
  const buckets: Record<RunSidebarSection, RunSummary[]> = { working: [], active: [], settled: [] };
  for (const run of runs) buckets[resolveRunSidebarSection(run.status)].push(run);
  return {
    working: sortRunsForSidebar(buckets.working, "created_at"),
    active: sortRunsForSidebar(buckets.active, order),
    settled: sortRunsForSidebar(buckets.settled, order),
  };
}

function runSearchFields(run: RunSummary): string[] {
  return [run.title, repoLabel(run.repoDir), run.branch ?? ""].map((field) =>
    field.toLocaleLowerCase("en-US"),
  );
}

export function filterRunsByQuery(runs: readonly RunSummary[], query: string): RunSummary[] {
  const sorted = sortRunsForSidebar(runs);
  const needle = query.trim().toLocaleLowerCase("en-US");
  if (needle === "") return sorted;
  return sorted.filter((run) => runSearchFields(run).some((field) => field.includes(needle)));
}

export function resolveRunIndicatorTone(status: RunStatus): RunIndicatorTone | null {
  switch (status) {
    case "running":
      return "working";
    case "awaiting_approval":
      return "input";
    case "completed":
      return "done";
    case "failed":
      return "failed";
    case "cancelled":
    case "stale":
    case "unknown":
      return null;
  }
}
