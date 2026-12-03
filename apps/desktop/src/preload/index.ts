import { contextBridge, ipcRenderer } from "electron";
import type { ApproveRequest, DesktopApi, EngineEvent, ProviderId, Settings, StartRunRequest } from "../shared/types";

const api: DesktopApi = {
  listRuns: (folder: string) => ipcRenderer.invoke("runs:list", folder),
  openRun: (runId: string, repoDir: string) => ipcRenderer.invoke("runs:open", { runId, repoDir }),
  startRun: (request: StartRunRequest) => ipcRenderer.invoke("run:start", request),
  cancelRun: (runId: string, repoDir: string) => ipcRenderer.invoke("run:cancel", runId, repoDir),
  resumeRun: (runId: string, repoDir: string) => ipcRenderer.invoke("run:resume", runId, repoDir),
  getGate: (runId: string, repoDir: string) => ipcRenderer.invoke("gate:get", runId, repoDir),
  approve: (request: ApproveRequest) => ipcRenderer.invoke("gate:approve", request),
  doctor: () => ipcRenderer.invoke("providers:doctor"),
  grantConsent: (providerId: ProviderId) => ipcRenderer.invoke("providers:consent", providerId),
  getSettings: () => ipcRenderer.invoke("settings:get"),
  saveSettings: (settings: Settings) => ipcRenderer.invoke("settings:set", settings),
  readArtifact: (runId: string, repoDir: string, relPath: string) =>
    ipcRenderer.invoke("artifact:read", { runId, repoDir, relPath }),
  onEvents: (runId: string, handler: (batch: { events: EngineEvent[]; warnings: string[] }) => void) => {
    const listener = (_event: unknown, payload: { runId: string; events: EngineEvent[]; warnings: string[] }) => {
      if (payload.runId === runId) handler({ events: payload.events, warnings: payload.warnings });
    };
    ipcRenderer.on("run:events", listener);
    return () => ipcRenderer.removeListener("run:events", listener);
  },
};

contextBridge.exposeInMainWorld("desktop", api);

