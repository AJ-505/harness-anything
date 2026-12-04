import { useEffect, useMemo, useRef, useState } from "react";
import type { ApproveRequest, GateView, ProviderId, ProviderView, RunDetail, RunSummary, Settings } from "../shared/types";
import { demoDetails, demoProviders, demoRuns } from "../shared/demo";
import { RunList } from "./components/RunList";
import { RunDetail as RunDetailView } from "./components/RunDetail";
import { Gate } from "./components/Gate";
import { Providers } from "./components/Providers";
import { SettingsView } from "./components/Settings";
import { CommandPalette } from "./components/CommandPalette";

type View = "runs" | "provider" | "settings";

const FALLBACK_SETTINGS: Settings = {
  enginePath: null,
  lastFolder: null,
  theme: "dark",
  notifications: false,
  updateCheck: false,
  telemetry: false,
};

export function App(): React.JSX.Element {
  const [runs, setRuns] = useState<RunSummary[]>(demoRuns);
  const [selectedId, setSelectedId] = useState<string | null>(demoRuns[0]?.id ?? null);
  const [detail, setDetail] = useState<RunDetail | null>(demoDetails[demoRuns[0]?.id ?? ""] ?? null);
  const initialView = new URLSearchParams(window.location.search).get("view");
  const keepInitialGate = useRef(initialView === "gate");
  const [gate, setGate] = useState<GateView | null>(
    initialView === "gate" ? (demoDetails[demoRuns[0]?.id ?? ""]?.gate ?? null) : null,
  );
  const [providers, setProviders] = useState<ProviderView[]>(demoProviders);
  const [settings, setSettings] = useState<Settings>(FALLBACK_SETTINGS);
  const [view, setView] = useState<View>(initialView === "providers" ? "provider" : "runs");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const desktop = window.desktop;
    if (!desktop) return;
    void Promise.all([desktop.listRuns(""), desktop.doctor(), desktop.getSettings()])
      .then(([nextRuns, nextProviders, nextSettings]) => {
        if (nextRuns.length > 0) {
          setRuns(nextRuns);
          setSelectedId(nextRuns[0]?.id ?? null);
        }
        setProviders(nextProviders);
        setSettings(nextSettings);
        return undefined;
      })
      .catch(() => {
        setToast("The engine is not available. Showing demo runs.");
        return undefined;
      });
  }, []);

  useEffect(() => {
    const handler = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
      if (event.key === "Escape") setPaletteOpen(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const desktop = window.desktop;
    if (!desktop || !selectedId) return;
    const run = runs.find((item) => item.id === selectedId);
    if (!run) return;
    void desktop
      .openRun(run.id, run.repoDir)
      .then((next) => {
        setDetail(next);
        if (!keepInitialGate.current) setGate(null);
        setView("runs");
        return undefined;
      })
      .catch((error: unknown) => {
        setToast(String(error));
        return undefined;
      });
  }, [selectedId, runs]);

  const selected = detail ?? (selectedId ? demoDetails[selectedId] ?? null : null);
  const needsYou = useMemo(() => runs.filter((run) => run.needsAttention).length, [runs]);

  async function startRun(): Promise<void> {
    setBusy(true);
    try {
      const desktop = window.desktop;
      if (!desktop) {
        setToast("Demo mode: start is disabled without the engine.");
        return;
      }
      const result = await desktop.startRun({
        repoDir: "/demo/acme-dashboard",
        prompt: "Add a CSV export to the reports page",
        files: [],
        level: "full",
        policy: "workspace",
        budgetUsd: 12,
        unattended: false,
      });
      setToast(`Run ${result.runId} started.`);
      const next = await desktop.listRuns("");
      setRuns(next.length > 0 ? next : runs);
    } catch (error) {
      setToast(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function approve(request: ApproveRequest): Promise<void> {
    setBusy(true);
    try {
      const desktop = window.desktop;
      if (desktop) await desktop.approve(request);
      setGate((current) => {
        if (!current) return current;
        const next = {
          ...current,
          decided: {
            at: new Date().toISOString(),
            decision: request.decision,
            specSha256: request.specSha256,
            accepted: request.accepted,
            corrected: request.corrected,
          },
        } as GateView;
        setDetail((detailState) => (detailState ? { ...detailState, gate: next } : detailState));
        return next;
      });
      setToast(request.decision === "approve" ? "Build approved. The run continues." : "Decision recorded.");
      setView("runs");
    } catch (error) {
      setToast(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function grantConsent(id: ProviderId): Promise<void> {
    try {
      await window.desktop?.grantConsent(id);
      const next = await window.desktop?.doctor();
      if (next) setProviders(next);
      setToast("Kiro consent recorded for this machine.");
    } catch (error) {
      setToast(String(error));
    }
  }

  async function saveSettings(next: Settings): Promise<void> {
    setSettings(next);
    try {
      await window.desktop?.saveSettings(next);
      setToast("Settings saved.");
    } catch (error) {
      setToast(String(error));
    }
  }

  function openRun(id: string): void {
    setSelectedId(id);
    const demo = demoDetails[id] ?? null;
    if (demo) {
      setDetail(demo);
      setGate(null);
    }
    setView("runs");
  }

  function openGate(): void {
    if (gate) setView("runs");
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true" />
          <div>
            <div className="brand-name">HARNESSIFY</div>
            <div className="brand-sub">control room</div>
          </div>
        </div>

        <nav className="nav" aria-label="Main">
          <button className={view === "runs" ? "nav-item active" : "nav-item"} onClick={() => setView("runs")}>
            <span>Runs</span>
            <span className="nav-count">{runs.length}</span>
          </button>
          <button className="nav-item" onClick={() => setView("runs")}>
            <span>Needs you</span>
            <span className="nav-count accent">{needsYou}</span>
          </button>
          <button className={view === "provider" ? "nav-item active" : "nav-item"} onClick={() => setView("provider")}>
            <span>Providers</span>
          </button>
          <button className={view === "settings" ? "nav-item active" : "nav-item"} onClick={() => setView("settings")}>
            <span>Settings</span>
          </button>
        </nav>

        <div className="sidebar-rule" />
        <RunList runs={runs} selectedId={selectedId} onSelect={openRun} onNewRun={() => void startRun()} />

        <div className="sidebar-foot">
          <div className="engine-dot" />
          <span>demo engine</span>
          <button className="link" onClick={() => setPaletteOpen(true)}>
            Cmd K
          </button>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="crumbs">
            <span>acme / dashboard</span>
            <span className="crumb-sep">/</span>
            <strong>{selected?.title ?? "Runs"}</strong>
          </div>
          <div className="topbar-actions">
            <button className="ghost" onClick={() => setView("provider")}>
              Providers
            </button>
            <button className="primary" onClick={() => void startRun()} disabled={busy}>
              {busy ? "Starting..." : "New run"}
            </button>
          </div>
        </header>

        <div className="content">
          {view === "provider" ? (
            <Providers
              providers={providers}
              demo
              onConsent={(id) => void grantConsent(id)}
              onRefresh={() => void window.desktop?.doctor().then(setProviders)}
            />
          ) : view === "settings" ? (
            <SettingsView settings={settings} onSave={(next) => void saveSettings(next)} />
          ) : selected ? (
            <RunDetailView
              run={selected}
              onBack={() => setView("runs")}
              onOpenGate={() => setGate(selected.gate)}
              onCancel={() => void window.desktop?.cancelRun(selected.id, selected.repoDir)}
            />
          ) : (
            <div className="empty">
              <div className="empty-mark">[ ]</div>
              <h1>No run selected</h1>
              <p>Pick a run from the left, or start a new one.</p>
              <button className="primary" onClick={() => void startRun()}>
                Start a run
              </button>
            </div>
          )}
        </div>
      </main>

      {gate && selected && view === "runs" ? (
        <div className="gate-overlay">
        <Gate
          gate={gate}
          onApprove={approve}
          onReject={(note) =>
            void approve({
              runId: gate.runId,
              specSha256: gate.specSha256,
              decision: "reject",
              accepted: [],
              corrected: [],
              note,
            })
          }
          onBack={() => setGate(null)}
        />
        </div>
      ) : null}

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        commands={[
          { id: "new", label: "Start a new run", hint: "N", run: () => void startRun() },
          { id: "providers", label: "Open providers", hint: "P", run: () => setView("provider") },
          { id: "settings", label: "Open settings", hint: ",", run: () => setView("settings") },
          { id: "gate", label: "Open the approval gate", hint: "G G", run: openGate },
        ]}
      />

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}
