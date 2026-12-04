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
    const chat = await sourceFiles(join(SRC, "renderer/components/chat"));
    const offenders: string[] = [];
    for (const file of chat) {
      const text = await readFile(file, "utf8");
      if (text.includes("onApprove") || text.includes("Approve as written")) offenders.push(relative(SRC, file));
    }
    expect(offenders).toEqual([]);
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

const SCREENS = join(SRC, "renderer/components/screens");
const KIRO_QUOTE_SOURCE = "'\"Use through third-party automation harnesses (such as OpenClaw) that route requests outside of Kiro\\'s native interfaces is not permitted.\"'";

async function screenText(name: string): Promise<string> {
  return readFile(join(SCREENS, name), "utf8");
}

describe("screen copy guardrails", () => {
  it("keeps the gate blocker strings", async () => {
    const gate = await screenText("GateDialog.tsx");
    const blockers = [
      "The spec hash on screen is not 64 lowercase hex characters. Reload the gate before approving.",
      "A correction is still open. Save or cancel it.",
      "Open the Not covered section.",
      "risky assumption",
      "still",
      "a decision.",
    ];
    for (const blocker of blockers) expect(gate).toContain(blocker);
  });

  it("keeps the gate approval and rejection guards", async () => {
    const gate = await screenText("GateDialog.tsx");
    expect(gate).toContain("const SPEC_HASH = /^[0-9a-f]{64}$/;");
    expect(gate).toContain("if (!canApprove) return;");
    expect(gate).toContain("disabled={!canApprove}");
    expect(gate).toContain("if (note.length === 0) return;");
    expect(gate).toContain("disabled={rejectReason.trim().length === 0}");
    expect(gate).toContain("A reason is required.");
    expect(gate).toContain("Reject run");
  });

  it("keeps the Kiro quote byte-identical and gates Enable Kiro on the checkbox", async () => {
    const dialog = await screenText("KiroConsentDialog.tsx");
    const quote = dialog.match(/KIRO_QUOTE =\s*('[^\n]*');/)?.[1];
    expect(quote).toBe(KIRO_QUOTE_SOURCE);
    expect(quote).toContain("OpenClaw");
    expect(dialog).toContain("Enable Kiro");
    expect(dialog).toContain("disabled={!confirmed}");
    expect(dialog).toContain("I have confirmed that my Kiro plan permits this.");
  });

  it("keeps the provider demo banner and the Amp note", async () => {
    const panel = await screenText("ProvidersPanel.tsx");
    const copy = [
      "Demo data. Provider versions and auth states are fixtures, not live checks. The engine doctor is the source of truth.",
      "Amp is not shipped in this build. Only a community ACP wrapper exists, so there is no vendor transport to run.",
    ];
    for (const line of copy) expect(panel).toContain(line);
  });

  it("keeps the settings copy and theme values", async () => {
    const settings = await screenText("SettingsScreen.tsx");
    const copy = [
      "Leave empty to use the bundled engine, then PATH",
      "The app never runs the Windows .cmd shim. It runs Node with the CLI entry.",
      "Dark is the default. The signal color is reserved for live state and the primary action.",
      "Desktop notification when a run ends or needs approval",
      "Check for updates on launch",
      "Notifications never include prompt text or model output.",
      "Provider CLIs and the engine have their own network and telemetry behaviour, which the app does not control.",
    ];
    for (const line of copy) expect(settings).toContain(line);
    expect(settings).toContain('const THEMES: Settings["theme"][] = ["dark", "light", "system"];');
    expect(settings).toContain("if (isTheme(value)) onSaveSettings({ ...settings, theme: value });");
  });

  it("never turns telemetry on from a screen", async () => {
    const files = await sourceFiles(SCREENS);
    const offenders: string[] = [];
    for (const file of files) {
      const text = await readFile(file, "utf8");
      if (/telemetry:\s*true/.test(text)) offenders.push(relative(SRC, file));
    }
    expect(offenders).toEqual([]);
  });

  it("keeps comments out of the screens", async () => {
    const files = await sourceFiles(SCREENS);
    const offenders: string[] = [];
    for (const file of files) {
      const text = await readFile(file, "utf8");
      if (/\/\/|\/\*|\{\/\*/.test(text)) offenders.push(relative(SRC, file));
    }
    expect(offenders).toEqual([]);
  });
});
