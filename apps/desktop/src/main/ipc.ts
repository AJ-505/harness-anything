import { ipcMain, shell } from "electron";
import type { IpcMainInvokeEvent } from "electron";
import { readFile, stat } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import type { ProviderId, RunDetail, RunSummary, Settings } from "../shared/types";
import { demoDetails, demoProviders, demoRuns } from "../shared/demo";
import { validateApproveRequest, validateSettings, validateStartRequest } from "../shared/validation";
import { SettingsStore } from "./settings";
import { providersWithConsent } from "./providers/registry";
import { loadRun, scanRuns } from "./runs/run-store";
import { resolveInside } from "./runs/path-guard";

const MAX_ARTIFACT = 5 * 1024 * 1024;
const demoState = new Map(demoRuns.map((run) => [run.id, structuredClone(run)]));
const demoDetailsState = new Map(Object.entries(demoDetails).map(([id, detail]) => [id, structuredClone(detail)]));

function trustedSender(event: IpcMainInvokeEvent): boolean {
  const raw = event.senderFrame?.url ?? "";
  try {
    const url = new URL(raw);
    if (url.protocol === "app:") return url.host === "bundle";
    return url.protocol === "http:" && url.hostname === "localhost" && url.port === "5173";
  } catch {
    return false;
  }
}

function handle<TArgs extends unknown[], TResult>(
  channel: string,
  fn: (event: IpcMainInvokeEvent, ...args: TArgs) => Promise<TResult> | TResult,
): void {
  ipcMain.handle(channel, async (event, ...args: unknown[]) => {
    if (!trustedSender(event)) throw new Error("Untrusted IPC sender");
    return fn(event, ...(args as TArgs));
  });
}

async function isDirectory(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

export function registerIpc(settings: SettingsStore): void {
  handle<[string], RunSummary[]>("runs:list", async (_event, folder) => {
    if (typeof folder !== "string" || folder.length > 4096 || !isAbsolute(folder) || !(await isDirectory(folder))) {
      return [...demoState.values()];
    }
    const runs = await scanRuns(folder);
    return runs.length > 0 ? runs : [...demoState.values()];
  });

  handle<[{ runId: string; repoDir: string }], RunDetail>("runs:open", async (_event, request) => {
    if (!request || typeof request.runId !== "string" || typeof request.repoDir !== "string") {
      throw new Error("Invalid run request");
    }
    if (!isAbsolute(request.repoDir) || request.repoDir.length > 4096 || request.repoDir.includes("\0")) {
      throw new Error("Invalid repo path");
    }
    const demo = demoDetailsState.get(request.runId);
    if (demo) return demo;
    return loadRun(request.repoDir, request.runId);
  });

  handle<[unknown], { runId: string }>("run:start", async (_event, raw) => {
    const request = validateStartRequest(raw);
    const runId = `run-${Date.now().toString(36)}`;
    const summary: RunSummary = {
      id: runId,
      repoDir: request.repoDir,
      title: request.prompt.slice(0, 80),
      status: "running",
      stage: "intake",
      startedAt: new Date().toISOString(),
      lastEventAt: new Date().toISOString(),
      eventCount: 0,
      seats: [],
      verification: { tests: "not recorded", typecheck: "not recorded", reviewVerdict: "not recorded" },
      needsAttention: false,
      statusSource: "derived by the app",
    };
    demoState.set(runId, summary);
    demoDetailsState.set(runId, { ...summary, events: [], gate: null, artifacts: [], warnings: [] });
    return { runId };
  });

  handle<[string, string], void>("run:cancel", async (_event, runId, _repoDir) => {
    const run = demoState.get(runId);
    if (run) demoState.set(runId, { ...run, status: "cancelled", needsAttention: false });
  });

  handle<[string, string], void>("run:resume", async (_event, runId, _repoDir) => {
    const run = demoState.get(runId);
    if (run) demoState.set(runId, { ...run, status: "running" });
  });

  handle<[string, string], RunDetail["gate"]>("gate:get", async (_event, runId, _repoDir) => {
    return demoDetailsState.get(runId)?.gate ?? null;
  });

  handle<[unknown], void>("gate:approve", async (_event, raw) => {
    const request = validateApproveRequest(raw);
    const detail = demoDetailsState.get(request.runId);
    if (!detail?.gate) throw new Error("Gate not found");
    if (detail.gate.specSha256 !== request.specSha256) throw new Error("The spec changed since it was shown");
    if (request.decision === "approve" && detail.gate.riskyPlan.concat(detail.gate.riskySpec).some((a) => !request.accepted.includes(a.index) && !request.corrected.some((c) => c.index === a.index))) {
      throw new Error("Every risky assumption must be accepted or corrected");
    }
    detail.gate = {
      ...detail.gate,
      decided: {
        at: new Date().toISOString(),
        decision: request.decision,
        specSha256: request.specSha256,
        accepted: request.accepted,
        corrected: request.corrected,
      },
    };
    detail.status = request.decision === "approve" ? "running" : "cancelled";
    detail.stage = request.decision === "approve" ? "build" : "gate";
    demoDetailsState.set(request.runId, detail);
    const summary = demoState.get(request.runId);
    if (summary) demoState.set(request.runId, { ...summary, status: detail.status, stage: detail.stage });
  });

  handle<[], typeof demoProviders>("providers:doctor", async () => {
    const consent = await settings.getConsent();
    return providersWithConsent(consent);
  });

  handle<[ProviderId], void>("providers:consent", async (_event, id) => {
    if (id !== "kiro-cli") throw new Error("No consent is required for this provider");
    await settings.grantKiroConsent();
  });

  handle<[], Settings>("settings:get", async () => settings.load());
  handle<[unknown], void>("settings:set", async (_event, next) => settings.save(validateSettings(next)));

  handle<[{ runId: string; repoDir: string; relPath: string }], { text: string; truncated: boolean }>(
    "artifact:read",
    async (_event, request) => {
      const demo = demoDetailsState.get(request.runId);
      if (demo) {
        return {
          text: `# ${demo.title}\n\nThis is a demo artifact. The real file lives at \`${request.relPath}\`.\n\n- The app reads artifacts only inside the run folder.\n- Files are capped at 5 MB.\n- Raw HTML is never inserted into the page.`,
          truncated: false,
        };
      }
      const roots = [join(request.repoDir, "runs", request.runId), join(request.repoDir, ".osa", "runs", request.runId)];
      const found = await Promise.all(
        roots.map(async (root) => {
          try {
            const candidate = await resolveInside(root, request.relPath);
            return (await stat(candidate)).isFile() ? candidate : null;
          } catch {
            return null;
          }
        }),
      );
      const path = found.find((candidate): candidate is string => candidate !== null) ?? null;
      if (!path) throw new Error("Artifact not found inside the run folder");
      const info = await stat(path);
      if (info.size > MAX_ARTIFACT) return { text: "", truncated: true };
      return { text: await readFile(path, "utf8"), truncated: false };
    },
  );

  ipcMain.handle("shell:open-external", async (event, url: unknown) => {
    if (!trustedSender(event)) throw new Error("Untrusted IPC sender");
    if (typeof url !== "string" || !url.startsWith("https://") || url.length > 4096) throw new Error("Only https links can open");
    await shell.openExternal(url);
  });
}

