import { useEffect, useRef, useState } from "react";

import { SidebarInset } from "~/components/ui/sidebar";
import { TooltipProvider } from "~/components/ui/tooltip";
import { demoDetails, demoProviders, demoRuns } from "../shared/demo";
import type {
  ApproveRequest,
  GateView,
  ProviderId,
  ProviderView,
  RunDetail,
  RunSummary,
  Settings,
} from "../shared/types";
import { ThreadView } from "./components/chat/ThreadView";
import { EmptyThreadState } from "./components/chat/EmptyThreadState";
import { RunComposer, type RunComposerSubmission } from "./components/composer/RunComposer";
import { AppSidebar } from "./components/sidebar/AppSidebar";
import { AppSidebarLayout } from "./components/sidebar/AppSidebarLayout";
import { GateDialog } from "./components/screens/GateDialog";
import { KiroConsentDialog } from "./components/screens/KiroConsentDialog";
import { RunCommandPalette } from "./components/screens/RunCommandPalette";
import { SettingsScreen, type SettingsSectionId } from "./components/screens/SettingsScreen";
import { Toaster } from "./components/screens/Toaster";
import {
  canStepBack,
  canStepForward,
  createNavigationHistory,
  replaceCurrent,
  stepBack,
  stepForward,
  visitEntry,
  type NavigationHistory,
} from "./lib/navigationHistory";
import { shouldClearGate } from "./lib/gateSelection";
import { applyTheme, readStoredTheme } from "./lib/theme";
import { isLiveStatus, repoName } from "./lib/runTimeline";

const INITIAL_VIEW = new URLSearchParams(window.location.search).get("view");
const INITIAL_SETTINGS_SECTION: SettingsSectionId = INITIAL_VIEW === "providers" ? "providers" : "general";
const DEMO_REPO_DIR = "/demo/acme-dashboard";
const DEMO_START_REASON = "Demo mode: start is disabled without the engine.";
const RUN_BUDGET_USD = 12;
const TOAST_MS = 4000;

const FALLBACK_SETTINGS: Settings = {
  enginePath: null,
  lastFolder: null,
  theme: "dark",
  notifications: false,
  updateCheck: false,
  telemetry: false,
};

const FIRST_DEMO_ID = demoRuns[0]?.id ?? "";

function defaultDraftRepoDir(settings: Settings): string | null {
  return settings.lastFolder ?? (window.desktop ? null : DEMO_REPO_DIR);
}

export function App(): React.JSX.Element {
  const [runs, setRuns] = useState<RunSummary[]>(demoRuns);
  const [navigation, setNavigation] = useState(() => createNavigationHistory(demoRuns[0]?.id ?? null));
  const selectedId = navigation.current;
  const [detail, setDetail] = useState<RunDetail | null>(demoDetails[FIRST_DEMO_ID] ?? null);
  const keepInitialGate = useRef(INITIAL_VIEW === "gate");
  const openedRunId = useRef<string | null>(selectedId);
  const [gate, setGate] = useState<GateView | null>(
    INITIAL_VIEW === "gate" ? (demoDetails[FIRST_DEMO_ID]?.gate ?? null) : null,
  );
  const [providers, setProviders] = useState<ProviderView[]>(demoProviders);
  const [settings, setSettings] = useState<Settings>(() => ({ ...FALLBACK_SETTINGS, theme: readStoredTheme() }));
  const [settingsOpen, setSettingsOpen] = useState(
    INITIAL_VIEW === "settings" || INITIAL_VIEW === "providers",
  );
  const [rightPanelOpen, setRightPanelOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [consentProviderId, setConsentProviderId] = useState<ProviderId | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [draftRepoDir, setDraftRepoDir] = useState<string | null>(null);

  const selectedRun = detail && detail.id === selectedId ? detail : null;
  const composerRepoDir = selectedRun?.repoDir ?? draftRepoDir;
  const draftRepoName = draftRepoDir === null ? null : repoName(draftRepoDir);
  const consentProvider = providers.find((provider) => provider.id === consentProviderId) ?? null;

  useEffect(() => {
    const desktop = window.desktop;
    if (!desktop) return;
    const loadEngineState = async (): Promise<void> => {
      const [nextRuns, nextProviders, nextSettings] = await Promise.all([
        desktop.listRuns(""),
        desktop.doctor(),
        desktop.getSettings(),
      ]);
      if (nextRuns.length > 0) {
        setRuns(nextRuns);
        setNavigation((history) => replaceCurrent(history, nextRuns[0]?.id ?? null));
      }
      setProviders(nextProviders);
      setSettings(nextSettings);
      setDraftRepoDir(nextSettings.lastFolder);
    };
    void loadEngineState().catch(() => setToast("The engine is not available. Showing demo runs."));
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
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => applyTheme(settings.theme), [settings.theme]);

  useEffect(() => {
    const desktop = window.desktop;
    if (!desktop || !selectedId) return;
    const run = runs.find((item) => item.id === selectedId);
    if (!run) return;
    const previousRunId = openedRunId.current;
    openedRunId.current = selectedId;
    const openSelectedRun = async (): Promise<void> => {
      const next = await desktop.openRun(run.id, run.repoDir);
      setDetail(next);
      if (shouldClearGate(previousRunId, selectedId) && !keepInitialGate.current) setGate(null);
    };
    void openSelectedRun().catch((error: unknown) => setToast(String(error)));
  }, [selectedId, runs]);

  useEffect(() => {
    const desktop = window.desktop;
    if (!desktop || selectedId === null) return;
    return desktop.onEvents(selectedId, (batch) => {
      setDetail((current) =>
        current && current.id === selectedId
          ? {
              ...current,
              events: [...current.events, ...batch.events],
              warnings: [...current.warnings, ...batch.warnings],
            }
          : current,
      );
    });
  }, [selectedId]);

  async function refreshProviders(): Promise<void> {
    const desktop = window.desktop;
    if (!desktop) return;
    try {
      setProviders(await desktop.doctor());
    } catch (error) {
      setToast(String(error));
    }
  }

  function navigateTo(next: NavigationHistory): void {
    if (next === navigation) return;
    setNavigation(next);
    setGate(null);
    if (!window.desktop) {
      setDetail(next.current === null ? null : (demoDetails[next.current] ?? null));
    }
  }

  function selectRun(runId: string): void {
    navigateTo(visitEntry(navigation, runId));
  }

  function startNewRun(repoDir: string | null): void {
    setDraftRepoDir(repoDir ?? defaultDraftRepoDir(settings));
    navigateTo(visitEntry(navigation, null));
  }

  function chooseFolder(): void {
    setToast("Choosing a folder needs a folder picker in the engine bridge, which is not built yet.");
  }

  function goBack(): void {
    navigateTo(stepBack(navigation));
  }

  function goForward(): void {
    navigateTo(stepForward(navigation));
  }

  async function startRun({ prompt, options }: RunComposerSubmission): Promise<void> {
    const desktop = window.desktop;
    if (!desktop) {
      setToast(DEMO_START_REASON);
      return;
    }
    if (composerRepoDir === null) return;
    setBusy(true);
    try {
      const result = await desktop.startRun({
        repoDir: composerRepoDir,
        prompt,
        files: [],
        level: options.level,
        policy: options.policy,
        budgetUsd: RUN_BUDGET_USD,
        unattended: false,
      });
      setToast(`Run ${result.runId} started.`);
      const next = await desktop.listRuns("");
      if (next.length > 0) setRuns(next);
      setNavigation((history) => visitEntry(history, result.runId));
    } catch (error) {
      setToast(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function cancelRun(): Promise<void> {
    if (!selectedRun) return;
    try {
      await window.desktop?.cancelRun(selectedRun.id, selectedRun.repoDir);
    } catch (error) {
      setToast(String(error));
    }
  }

  async function resumeRun(): Promise<void> {
    if (!selectedRun) return;
    try {
      await window.desktop?.resumeRun(selectedRun.id, selectedRun.repoDir);
    } catch (error) {
      setToast(String(error));
    }
  }

  async function openGate(): Promise<void> {
    if (!selectedRun) return;
    const desktop = window.desktop;
    if (selectedRun.gate !== null || !desktop) {
      setGate(selectedRun.gate);
      return;
    }
    try {
      setGate(await desktop.getGate(selectedRun.id, selectedRun.repoDir));
    } catch (error) {
      setToast(String(error));
    }
  }

  async function approveRequest(request: ApproveRequest): Promise<void> {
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
    } catch (error) {
      setToast(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function grantConsent(id: ProviderId): Promise<void> {
    try {
      await window.desktop?.grantConsent(id);
      await refreshProviders();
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

  const selectedLive = selectedRun !== null && isLiveStatus(selectedRun.status);
  const composer = (
    <RunComposer
      providers={providers}
      repoDir={composerRepoDir}
      busy={busy || selectedLive}
      disabledReason={window.desktop ? null : DEMO_START_REASON}
      onSubmit={(request) => void startRun(request)}
      onChooseFolder={chooseFolder}
      onRequestConsent={setConsentProviderId}
      onStop={selectedRun ? () => void cancelRun() : undefined}
    />
  );

  return (
    <TooltipProvider delay={150} closeDelay={0} timeout={400}>
      <AppSidebarLayout
        sidebar={
          <AppSidebar
            runs={runs}
            selectedRunId={selectedId}
            activeView={settingsOpen ? "settings" : "runs"}
            onSelectRun={selectRun}
            onNewRun={startNewRun}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenSearch={() => setPaletteOpen(true)}
            canGoBack={canStepBack(navigation)}
            canGoForward={canStepForward(navigation)}
            onBack={goBack}
            onForward={goForward}
            onAddProject={chooseFolder}
          />
        }
      >
        {selectedRun ? (
          <SidebarInset className="h-dvh min-h-0 overflow-hidden">
            <ThreadView
              run={selectedRun}
              onOpenGate={() => void openGate()}
              composer={composer}
              rightPanelOpen={rightPanelOpen}
              onToggleRightPanel={() => setRightPanelOpen((open) => !open)}
              onResume={() => void resumeRun()}
            />
          </SidebarInset>
        ) : (
          <EmptyThreadState
            repoName={draftRepoName}
            onClearProject={() => setDraftRepoDir(null)}
            composer={composer}
          />
        )}

        {gate && selectedRun && !settingsOpen ? (
          <GateDialog
            gate={gate}
            onApprove={(request) => void approveRequest(request)}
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
        ) : null}

        {consentProvider ? (
          <KiroConsentDialog
            provider={consentProvider}
            onCancel={() => setConsentProviderId(null)}
            onConfirm={() => {
              const id = consentProvider.id;
              setConsentProviderId(null);
              void grantConsent(id);
            }}
          />
        ) : null}

        <RunCommandPalette
          open={paletteOpen}
          onOpenChange={setPaletteOpen}
          runs={runs}
          onSelectRun={selectRun}
          onNewRun={() => startNewRun(null)}
          onOpenSettings={() => setSettingsOpen(true)}
          onSetTheme={(theme) => void saveSettings({ ...settings, theme })}
        />

        <SettingsScreen
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          settings={settings}
          providers={providers}
          onSaveSettings={(next) => void saveSettings(next)}
          onRequestConsent={setConsentProviderId}
          onRefreshProviders={() => void refreshProviders()}
          demo={window.desktop === undefined}
          initialSection={INITIAL_SETTINGS_SECTION}
        />

        <Toaster message={toast} onDismiss={() => setToast(null)} />
      </AppSidebarLayout>
    </TooltipProvider>
  );
}
