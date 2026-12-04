import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  filterRunsByQuery,
  partitionRunsForSidebar,
  repoLabel,
  resolveRunIndicatorTone,
  resolveRunSidebarSection,
  sidebarRunTimestamp,
  sortRunsForSidebar,
  type RunIndicatorTone,
  type RunSidebarSection,
  type RunSortOrder,
} from "../src/renderer/lib/runGrouping";
import {
  formatCompactRelativeTime,
  formatWorkingDuration,
} from "../src/renderer/lib/timestampFormat";
import type { RunStatus, RunSummary } from "../src/shared/types";

const STATUSES: readonly RunStatus[] = [
  "running",
  "awaiting_approval",
  "completed",
  "failed",
  "cancelled",
  "stale",
  "unknown",
];

const EXPECTED_TONE: Record<RunStatus, RunIndicatorTone | null> = {
  running: "working",
  awaiting_approval: "input",
  completed: "done",
  failed: "failed",
  cancelled: null,
  stale: null,
  unknown: null,
};

const EXPECTED_SECTION: Record<RunStatus, RunSidebarSection> = {
  running: "working",
  awaiting_approval: "active",
  stale: "active",
  unknown: "active",
  completed: "settled",
  failed: "settled",
  cancelled: "settled",
};

const ORDERS: readonly RunSortOrder[] = ["updated_at", "created_at"];

const isoArb = fc
  .integer({ min: Date.UTC(2020, 0, 1), max: Date.UTC(2030, 0, 1) })
  .map((ms) => new Date(ms).toISOString());

const runArb: fc.Arbitrary<RunSummary> = fc.record({
  id: fc.stringMatching(/^[a-z0-9]{1,8}$/),
  repoDir: fc.constantFrom("/work/alpha", "/work/beta", "/work/alpha/", "C:\\repos\\gamma"),
  title: fc.string({ maxLength: 20 }),
  status: fc.constantFrom(...STATUSES),
  stage: fc.constant("build" as const),
  startedAt: fc.option(isoArb, { nil: null }),
  lastEventAt: fc.option(isoArb, { nil: null }),
  eventCount: fc.nat(),
  seats: fc.constant([]),
  verification: fc.constant({
    tests: "not recorded" as const,
    typecheck: "not recorded" as const,
    reviewVerdict: "",
  }),
  needsAttention: fc.boolean(),
  statusSource: fc.constant("engine" as const),
});

const runsArb = fc.array(runArb, { maxLength: 30 });

function timeOf(run: RunSummary, order: RunSortOrder): number {
  const timestamp = order === "created_at" ? run.startedAt : sidebarRunTimestamp(run);
  return timestamp === null ? Number.NEGATIVE_INFINITY : Date.parse(timestamp);
}

function expectNewestFirst(runs: readonly RunSummary[], order: RunSortOrder) {
  for (let index = 1; index < runs.length; index += 1) {
    const previous = runs[index - 1];
    const current = runs[index];
    if (previous === undefined || current === undefined) throw new Error("hole in array");
    expect(timeOf(previous, order)).toBeGreaterThanOrEqual(timeOf(current, order));
  }
}

function idCounts(runs: readonly RunSummary[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const run of runs) counts.set(run.id, (counts.get(run.id) ?? 0) + 1);
  return counts;
}

describe("resolveRunSidebarSection", () => {
  it("places every status in exactly one section", () => {
    fc.assert(
      fc.property(fc.constantFrom(...STATUSES), (status) => {
        expect(resolveRunSidebarSection(status)).toBe(EXPECTED_SECTION[status]);
      }),
    );
  });

  it("never drops a status from the sidebar", () => {
    fc.assert(
      fc.property(fc.constantFrom(...STATUSES), (status) => {
        expect(["working", "active", "settled"]).toContain(resolveRunSidebarSection(status));
      }),
    );
  });
});

describe("partitionRunsForSidebar", () => {
  it("keeps every run exactly once and in the section for its status", () => {
    fc.assert(
      fc.property(runsArb, fc.constantFrom(...ORDERS), (runs, order) => {
        const sections = partitionRunsForSidebar(runs, order);
        const placed = [...sections.working, ...sections.active, ...sections.settled];
        expect(placed).toHaveLength(runs.length);
        expect(idCounts(placed)).toEqual(idCounts(runs));
        for (const run of sections.working) expect(run.status).toBe("running");
        for (const run of sections.settled) {
          expect(["completed", "failed", "cancelled"]).toContain(run.status);
        }
        for (const run of sections.active) {
          expect(["awaiting_approval", "stale", "unknown"]).toContain(run.status);
        }
      }),
    );
  });

  it("sorts the working shelf by start time regardless of the chosen order", () => {
    fc.assert(
      fc.property(runsArb, fc.constantFrom(...ORDERS), (runs, order) => {
        expectNewestFirst(partitionRunsForSidebar(runs, order).working, "created_at");
      }),
    );
  });

  it("sorts the main list and Settled by the chosen order", () => {
    fc.assert(
      fc.property(runsArb, fc.constantFrom(...ORDERS), (runs, order) => {
        const sections = partitionRunsForSidebar(runs, order);
        expectNewestFirst(sections.active, order);
        expectNewestFirst(sections.settled, order);
      }),
    );
  });

  it("returns empty sections for an empty input", () => {
    expect(partitionRunsForSidebar([], "updated_at")).toEqual({
      working: [],
      active: [],
      settled: [],
    });
  });
});

describe("sortRunsForSidebar", () => {
  it("is a permutation of its input", () => {
    fc.assert(
      fc.property(runsArb, fc.constantFrom(...ORDERS), (runs, order) => {
        const sorted = sortRunsForSidebar(runs, order);
        expect(sorted).toHaveLength(runs.length);
        expect(idCounts(sorted)).toEqual(idCounts(runs));
      }),
    );
  });

  it("is idempotent", () => {
    fc.assert(
      fc.property(runsArb, fc.constantFrom(...ORDERS), (runs, order) => {
        const once = sortRunsForSidebar(runs, order);
        expect(sortRunsForSidebar(once, order)).toEqual(once);
      }),
    );
  });

  it("breaks timestamp ties by id, descending", () => {
    const base = {
      repoDir: "/work/alpha",
      title: "t",
      status: "completed" as const,
      stage: "done" as const,
      startedAt: "2026-01-01T00:00:00.000Z",
      lastEventAt: "2026-01-01T00:00:00.000Z",
      eventCount: 1,
      seats: [],
      verification: { tests: "passed" as const, typecheck: "passed" as const, reviewVerdict: "" },
      needsAttention: false,
      statusSource: "engine" as const,
    };
    const runs = [
      { ...base, id: "a" },
      { ...base, id: "c" },
      { ...base, id: "b" },
    ];
    expect(sortRunsForSidebar(runs, "updated_at").map((run) => run.id)).toEqual(["c", "b", "a"]);
  });

  it("places runs without a timestamp after every timed run", () => {
    fc.assert(
      fc.property(runsArb, fc.constantFrom(...ORDERS), (runs, order) => {
        const sorted = sortRunsForSidebar(runs, order);
        const firstUntimed = sorted.findIndex((run) => timeOf(run, order) === Number.NEGATIVE_INFINITY);
        if (firstUntimed === -1) return;
        for (const run of sorted.slice(firstUntimed)) {
          expect(timeOf(run, order)).toBe(Number.NEGATIVE_INFINITY);
        }
      }),
    );
  });
});

describe("repoLabel", () => {
  it("returns the last path segment and ignores trailing separators", () => {
    fc.assert(
      fc.property(
        fc.stringMatching(/^[a-z]{0,8}$/),
        fc.stringMatching(/^[a-z]{1,8}$/),
        fc.nat({ max: 3 }),
        (prefix, segment, trailing) => {
          const repoDir = `${prefix}/${segment}${"/".repeat(trailing)}`;
          expect(repoLabel(repoDir)).toBe(segment);
        },
      ),
    );
  });
});

describe("filterRunsByQuery", () => {
  it("returns every run in sidebar order for a blank query", () => {
    fc.assert(
      fc.property(runsArb, fc.constantFrom("", "   ", "\t"), (runs, query) => {
        expect(filterRunsByQuery(runs, query)).toEqual(sortRunsForSidebar(runs));
      }),
    );
  });

  it("returns only runs drawn from the input, in sidebar order", () => {
    fc.assert(
      fc.property(runsArb, fc.string({ maxLength: 4 }), (runs, query) => {
        const results = filterRunsByQuery(runs, query);
        expect(results.length).toBeLessThanOrEqual(runs.length);
        for (const run of results) expect(runs).toContain(run);
        expect(results).toEqual(sortRunsForSidebar(results));
      }),
    );
  });

  it("ignores letter case", () => {
    fc.assert(
      fc.property(runsArb, fc.string({ maxLength: 4 }), (runs, query) => {
        expect(filterRunsByQuery(runs, query.toUpperCase())).toEqual(
          filterRunsByQuery(runs, query.toLowerCase()),
        );
      }),
    );
  });

  it("matches the branch name", () => {
    const run: RunSummary = {
      id: "r1",
      repoDir: "/work/alpha",
      title: "Untitled",
      status: "running",
      stage: "build",
      startedAt: null,
      lastEventAt: null,
      eventCount: 0,
      seats: [],
      verification: { tests: "not recorded", typecheck: "not recorded", reviewVerdict: "" },
      needsAttention: false,
      statusSource: "engine",
      branch: "feature/sidebar",
    };
    expect(filterRunsByQuery([run], "SIDEBAR")).toEqual([run]);
    expect(filterRunsByQuery([run], "nomatch")).toEqual([]);
  });
});

describe("resolveRunIndicatorTone", () => {
  it("maps every run status to its tone or to no tone", () => {
    fc.assert(
      fc.property(fc.constantFrom(...STATUSES), (status) => {
        expect(resolveRunIndicatorTone(status)).toBe(EXPECTED_TONE[status]);
      }),
    );
  });
});

describe("sidebarRunTimestamp", () => {
  it("prefers the last event over the start time", () => {
    const base: RunSummary = {
      id: "r2",
      repoDir: "/work/alpha",
      title: "t",
      status: "completed",
      stage: "done",
      startedAt: "2026-01-01T00:00:00.000Z",
      lastEventAt: "2026-01-02T00:00:00.000Z",
      eventCount: 3,
      seats: [],
      verification: { tests: "passed", typecheck: "passed", reviewVerdict: "" },
      needsAttention: false,
      statusSource: "engine",
    };
    expect(sidebarRunTimestamp(base)).toBe("2026-01-02T00:00:00.000Z");
    expect(sidebarRunTimestamp({ ...base, lastEventAt: null })).toBe("2026-01-01T00:00:00.000Z");
  });
});

describe("formatWorkingDuration", () => {
  it("reads the unit boundaries exactly", () => {
    expect(formatWorkingDuration(0)).toBe("0s");
    expect(formatWorkingDuration(59_999)).toBe("59s");
    expect(formatWorkingDuration(60_000)).toBe("1m");
    expect(formatWorkingDuration(3_599_999)).toBe("59m");
    expect(formatWorkingDuration(3_600_000)).toBe("1h 0m");
    expect(formatWorkingDuration(3_660_000)).toBe("1h 1m");
  });

  it("clamps negative and non-finite input to zero seconds", () => {
    expect(formatWorkingDuration(-5_000)).toBe("0s");
    expect(formatWorkingDuration(Number.NaN)).toBe("0s");
    expect(formatWorkingDuration(Number.POSITIVE_INFINITY)).toBe("0s");
  });

  it("renders seconds below one minute, minutes below one hour", () => {
    fc.assert(
      fc.property(fc.nat({ max: 59_999 }), (elapsedMs) => {
        expect(formatWorkingDuration(elapsedMs)).toBe(`${Math.floor(elapsedMs / 1000)}s`);
      }),
    );
    fc.assert(
      fc.property(fc.integer({ min: 60_000, max: 3_599_999 }), (elapsedMs) => {
        expect(formatWorkingDuration(elapsedMs)).toBe(`${Math.floor(elapsedMs / 60_000)}m`);
      }),
    );
  });

  it("renders hours and the remaining minutes from one hour upward", () => {
    fc.assert(
      fc.property(fc.nat({ max: 400 * 24 * 3600 * 1000 }), (elapsedMs) => {
        fc.pre(elapsedMs >= 3_600_000);
        const hours = Math.floor(elapsedMs / 3_600_000);
        const minutes = Math.floor(elapsedMs / 60_000) % 60;
        expect(formatWorkingDuration(elapsedMs)).toBe(`${hours}h ${minutes}m`);
      }),
    );
  });
});

describe("formatCompactRelativeTime", () => {
  it("reads zero elapsed time as now", () => {
    expect(formatCompactRelativeTime("2026-01-01T00:00:00.000Z", Date.UTC(2026, 0, 1))).toBe("now");
  });

  it("emits only now, minutes, hours or days", () => {
    fc.assert(
      fc.property(isoArb, fc.nat({ max: 10 * 365 * 24 * 3600 * 1000 }), (iso, elapsedMs) => {
        const label = formatCompactRelativeTime(iso, Date.parse(iso) + elapsedMs);
        expect(label).toMatch(/^(now|\d+[mhd])$/);
      }),
    );
  });

  it("returns an empty label for an unparseable timestamp", () => {
    expect(formatCompactRelativeTime("not a date", Date.now())).toBe("");
  });
});
