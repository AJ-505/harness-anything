import { describe, expect, it } from "vitest";
import { readdir, readFile } from "node:fs/promises";
import { extname, join, relative } from "node:path";
import { canApprove, riskyAssumptions } from "../src/shared/gate";
import { providersWithConsent } from "../src/main/providers/registry";
import { KIRO_TERMS_VERSION } from "../src/shared/types";
import type { Assumption, GateView } from "../src/shared/types";

const SRC = join(process.cwd(), "src");

async function sourceFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return sourceFiles(path);
      return [".ts", ".tsx"].includes(extname(path)) ? [path] : [];
    }),
  );
  return files.flat();
}

describe("structural guardrails", () => {
  it("never enables a shell, unsafe Electron flags, or provider permission bypasses", async () => {
    const files = await sourceFiles(SRC);
    const forbidden = [
      /shell:\s*true/,
      /nodeIntegration:\s*true/,
      /contextIsolation:\s*false/,
      /danger-full-access/,
      /eval\s*\(/,
    ];
    const offenders: string[] = [];
    for (const file of files) {
      const text = await readFile(file, "utf8");
      for (const rule of forbidden) {
        if (rule.test(text)) offenders.push(`${relative(SRC, file)} matched ${String(rule)}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("keeps dangerouslySetInnerHTML inside SafeMarkdown only", async () => {
    const files = await sourceFiles(SRC);
    const offenders: string[] = [];
    for (const file of files) {
      if (file.endsWith("SafeMarkdown.tsx")) continue;
      const text = await readFile(file, "utf8");
      if (text.includes("dangerouslySetInnerHTML")) offenders.push(relative(SRC, file));
    }
    expect(offenders).toEqual([]);
  });

  it("never reads a provider credential file", async () => {
    const files = await sourceFiles(SRC);
    const offenders: string[] = [];
    for (const file of files) {
      const text = await readFile(file, "utf8");
      if (/(\.claude|\.codex)[\\/]|auth\.json|credentials\.json/.test(text)) offenders.push(relative(SRC, file));
    }
    expect(offenders).toEqual([]);
  });

  it("keeps approval on the gate page only", async () => {
    const detail = await readFile(join(SRC, "renderer/components/RunDetail.tsx"), "utf8");
    expect(detail).not.toContain("onApprove");
    expect(detail).not.toContain("Approve as written");
  });

  it("expires Kiro consent when the terms version changes", () => {
    const stale = providersWithConsent({ kiroConsentAt: "2026-01-01", kiroTermsVersion: "old" });
    const current = providersWithConsent({ kiroConsentAt: "2026-01-01", kiroTermsVersion: KIRO_TERMS_VERSION });
    expect(stale.find((p) => p.id === "kiro-cli")?.consentGranted).toBe(false);
    expect(current.find((p) => p.id === "kiro-cli")?.consentGranted).toBe(true);
  });

  it("keeps the preload API one method per action, with no generic invoke", async () => {
    const preload = await readFile(join(SRC, "preload/index.ts"), "utf8");
    expect(preload).not.toMatch(/exposeInMainWorld\([^)]*ipcRenderer/);
    expect(preload).not.toMatch(/invoke\(channel/);
    expect(preload).toMatch(/getGate/);
    expect(preload).toMatch(/onEvents/);
  });
});

const makeGate = (riskyPlan: Assumption[], riskySpec: Assumption[] = [], decided = false): GateView => ({
    runId: "run-1",
    specSha256: "a".repeat(64),
    tldr: "t",
    riskyPlan,
    riskySpec,
    nonGoals: [],
    notCovered: [],
    seats: [],
    policy: "workspace",
    budgetUsd: 1,
    decided: decided
      ? { at: "2026-01-01T00:00:00.000Z", decision: "approve", specSha256: "a".repeat(64), accepted: [], corrected: [] }
      : undefined,
});


describe("gate invariant", () => {
  it("requires every risky assumption from both lists", () => {
    const g = makeGate(
      [{ index: 1, text: "one", tag: "risky" }],
      [
        { index: 2, text: "two", tag: "risky" },
        { index: 3, text: "safe", tag: "safe" },
      ],
    );
    expect(riskyAssumptions(g).map((a) => a.index)).toEqual([1, 2]);
    expect(canApprove(g, [1], [])).toBe(false);
    expect(canApprove(g, [1], [2])).toBe(true);
  });

  it("refuses a second approval", () => {
    const g = makeGate([{ index: 1, text: "one", tag: "risky" }], [], true);
    expect(canApprove(g, [1], [])).toBe(false);
  });
});
