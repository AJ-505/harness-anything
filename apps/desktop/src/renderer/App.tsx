import { useEffect, useMemo, useRef, useState } from "react";
import type { GateView, ProviderId, ProviderView, RunDetail, RunSummary, Settings } from "../shared/types";
import { demoDetails, demoProviders, demoRuns } from "../shared/demo";
import { RunList } from "./components/RunList";
import { RunDetail as RunDetailView } from "./components/RunDetail";
import { Gate } from "./components/Gate";
import { Providers } from "./components/Providers";
import { SettingsView } from "./components/Settings";
import { CommandPalette } from "./components/CommandPalette";
import { repoName } from "./components/StageRail";

type View = "runs" | "provider" | "settings";

const FALLBACK_SETTINGS: Settings = {
  enginePath: null,
  lastFolder: null,
  theme: "dark",
  notifications: false,
  updateCheck: false,
  telemetry: false,
};

function Icon({ name, size = 15 }: { name: "search" | "plus" | "left" | "right" | "panel" | "command" | "settings" | "send" | "branch"; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  if (name === "search") return <svg {...common}><circle cx="6.5" cy="6.5" r="4.25" /><path d="m9.8 9.8 3.3 3.3" /></svg>;
  if (name === "plus") return <svg {...common}><path d="M8 3v10M3 8h10" /></svg>;
  if (name === "left") return <svg {...common}><path d="m9.5 3.5-4.5 4.5 4.5 4.5" /></svg>;
  if (name === "right") return <svg {...common}><path d="m6.5 3.5 4.5 4.5-4.5 4.5" /></svg>;
  if (name === "panel") return <svg {...common}><rect x="2" y="3" width="12" height="10" rx="1.5" /><path d="M10 3v10" /></svg>;
  if (name === "command") return <svg {...common}><path d="M6 3a2 2 0 1 0 0 4h4a2 2 0 1 0 0-4v10a2 2 0 1 0 0-4H6a2 2 0 1 0 0 4" /></svg>;
  if (name === "settings") return <svg {...common}><path d="M3 4h10M3 8h10M3 12h10" /><circle cx="6" cy="4" r="1.3" fill="currentColor" stroke="none" /><circle cx="10" cy="8" r="1.3" fill="currentColor" stroke="none" /><circle cx="7" cy="12" r="1.3" fill="currentColor" stroke="none" /></svg>;
  if (name === "send") return <svg {...common}><path d="M8 13V3M4 7l4-4 4 4" /></svg>;
  return <svg {...common}><path d="M5 3v4a3 3 0 0 0 6 0V3" /><path d="M8 10v3" /></svg>;
}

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
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");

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
  const filteredRuns = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return runs;
    return runs.filter((run) => run.title.toLowerCase().includes(q) || repoName(run.repoDir).toLowerCase().includes(q));
  }, [runs, query]);

  const project = selected ? repoName(selected.repoDir) : "Runs";

  async function startRun(text?: string): Promise<void> {
    const prompt = (text ?? draft).trim() || "Start a new Harnessify run";
    setBusy(true);
    try {
      const desktop = window.desktop;
      if (!desktop) {
        setToast("Demo mode: start is disabled without the engine.");
        return;
      }
      const result = await desktop.startRun({
        repoDir: "/demo/acme-dashboard",
        prompt,
        files: [],
        level: "full",
        policy: "workspace",
        budgetUsd: 12,
        unattended: false,
      });
      setToast(`Run ${result.runId} started.`);
      setDraft("");
      const next = await desktop.listRuns("");
      setRuns(next.length > 0 ? next : runs);
    } catch (error) {
      setToast(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function approveRequest(request: import("../shared/types").ApproveRequest): Promise<void> {
    setBusy(true);
    try {
      const desktop = window.desktop;
      if (desktop) await desktop.approve(request);
      setGate((current) => {
        if (!current) return current;
        const next: GateView = {
          ...current,
          decided: {
            at: new Date().toISOString(),
            decision: request.decision,
            specSha256: request.specSha256,
            accepted: request.accepted,
            corrected: request.corrected,
          },
        };
        setDetail((state) => (state ? { ...state, gate: next } : state));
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
    if (!window.desktop) {
      const demo = demoDetails[id] ?? null;
      setDetail(demo);
      setGate(null);
    }
    setView("runs");
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-head">
          <div className="brand">
            <span className="brand-mark">H</span>
            <span className="brand-name">Harnessify</span>
          </div>
          <div className="history-buttons" aria-hidden="true">
            <button className="icon-button" aria-label="Back"><Icon name="left" size={13} /></button>
            <button className="icon-button" aria-label="Forward"><Icon name="right" size={13} /></button>
          </div>
        </div>

        <div className="sidebar-search">
          <Icon name="search" size={14} />
          <input
            aria-label="Search runs"
            placeholder="Search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {needsYou > 0 ? <span className="search-count">{needsYou}</span> : null}
          <button className="icon-button" aria-label="New run" onClick={() => void startRun("")}>
            <Icon name="plus" size={15} />
          </button>
        </div>

        <RunList runs={filteredRuns} selectedId={selectedId} onSelect={openRun} onNewRun={() => void startRun("")} />

        <div className="sidebar-foot">
          <button className={view === "provider" ? "foot-button active" : "foot-button"} onClick={() => setView("provider")}>
            <Icon name="branch" size={13} /> Providers
          </button>
          <button className={view === "settings" ? "foot-button active" : "foot-button"} onClick={() => setView("settings")}>
            <Icon name="settings" size={13} /> Settings
          </button>
          <button className="foot-button" onClick={() => setPaletteOpen(true)}>
            <Icon name="command" size={13} /> Cmd K
          </button>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="thread-crumbs">
            <span className="project-avatar">{project.slice(0, 2).toUpperCase()}</span>
            <span className="project-name">{project}</span>
            <span className="crumb-sep">/</span>
            <span className="thread-name">{selected?.title ?? "Runs"}</span>
          </div>
          <div className="topbar-actions">
            <button className="icon-button" aria-label="Toggle evidence panel"><Icon name="panel" /></button>
            <button className="icon-button" aria-label="Command palette" onClick={() => setPaletteOpen(true)}><Icon name="command" /></button>
            <button className="primary compact" onClick={() => void startRun("")} disabled={busy}>
              {busy ? "Starting" : "New run"}
            </button>
          </div>
        </header>

        <div className={view === "runs" && selected ? "content with-composer" : "content"}>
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
              onOpenGate={() => setGate(selected.gate)}
              onCancel={() => void window.desktop?.cancelRun(selected.id, selected.repoDir)}
            />
          ) : (
            <div className="empty">
              <div className="empty-mark">[ ]</div>
              <h1>No run selected</h1>
              <p>Pick a run from the left, or start a new one.</p>
              <button className="primary" onClick={() => void startRun("")}>Start a run</button>
            </div>
          )}
        </div>

        {view === "runs" && selected ? (
          <div className="composer-dock">
            <div className="composer">
              <textarea
                aria-label="Start a new run"
                className="composer-input"
                placeholder="What should Harnessify build?"
                rows={1}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void startRun();
                  }
                }}
              />
              <div className="composer-controls">
                <button className="composer-pill" type="button"><Icon name="plus" size={13} /> Attach</button>
                <span className="composer-mode">OSA · full</span>
                <span className="composer-key">Enter to start</span>
                <button className="composer-send" type="button" aria-label="Start run" onClick={() => void startRun()}>
                  <Icon name="send" size={16} />
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </main>

      {gate && selected && view === "runs" ? (
        <div className="gate-overlay">
          <Gate
            gate={gate}
            onApprove={approveRequest}
            onReject={(note) =>
              void approveRequest({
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
          { id: "new", label: "Start a new run", hint: "N", run: () => void startRun("") },
          { id: "providers", label: "Open providers", hint: "P", run: () => setView("provider") },
          { id: "settings", label: "Open settings", hint: ",", run: () => setView("settings") },
          { id: "gate", label: "Open the approval gate", hint: "G G", run: () => setGate(selected?.gate ?? null) },
        ]}
      />

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}
